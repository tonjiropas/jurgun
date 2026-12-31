import { DECKS, FRIEND_DECK, findDeckName, type Deck, type Question } from './decks';
import { cleanInput, normalize } from './text';
import { PICS } from './pics';
import { ICE_DECK, ICE_PICS } from './icebreak';
import { FUN_DECK, FUN_PICS } from './fun';
import { JOKE_DECK, JOKE_PICS } from './joke';
import { ODD_DECK, ODD_PICS } from './odd';
import { modeInfo } from './modes';
import { GUESS_DECKS, GUESS_PICS } from './more-guess';
import { VOTE_DECKS, VOTE_PICS } from './more-vote';
import { TEASE_DECK, TEASE_PICS } from './tease';
import { BaseRoom, shuffle } from './room';
import { DreamRoom } from './dream';
import { SpyRoom } from './spy';
import { TeaRoom } from './tea';
import { WordRoom } from './word';
import type { Ack, Award, Card, ClientState, GameId, Mode, Phase, RevealOption, Settings } from './types';

export const ANSWER_MS = 90_000;
export const VOTE_MS = 45_000;
export const POINTS_TRUTH = 1000;
export const POINTS_FOOL = 500;
/** voting modes: for each vote your answer gets */
export const POINTS_LOVED = 500;
/** "bet" card: a correct vote pays double, a wrong one costs this much */
export const BET_LOSS = 1000;
/** Modes with a question set of their own; classic mixes the decks the host picked. */
const MODE_DECKS: Partial<Record<Mode, Deck>> = {
  friends: FRIEND_DECK,
  tease: TEASE_DECK,
  icebreak: ICE_DECK,
  odd: ODD_DECK,
  fun: FUN_DECK,
  joke: JOKE_DECK,
  ...GUESS_DECKS,
  ...VOTE_DECKS,
};
const ALL_PICS: Record<string, string> = { ...PICS, ...TEASE_PICS, ...ICE_PICS, ...ODD_PICS, ...FUN_PICS, ...JOKE_PICS, ...GUESS_PICS, ...VOTE_PICS };
export const MIN_PLAYERS = 2;
/** voting modes: with two players there would be only one answer to vote for */
export const MIN_VOTING = 3;
export const BOT_ID = 'bot';
export const REACTIONS = ['👍'];

interface Option {
  id: string;
  text: string;
  isTruth: boolean;
  isBot?: boolean;
  authors: string[];
}

interface Stats {
  /** times they found the truth, counted per round host in friends mode ('' in classic) */
  found: Map<string, number>;
  fooled: number;
  fooledOthers: number;
  /** voting modes: votes received, counted per voter */
  loved: Map<string, number>;
  /** voting modes: rounds where their answer was the room's favourite */
  tops: number;
}

const newCards = (): Record<Card, boolean> => ({ cut: true, bet: true });

/** "รู้จักเพื่อน": answer, bluff and vote, in the modes listed in modes.ts. */
export class Room extends BaseRoom {
  readonly game = 'jurgun';
  phase: Phase = 'lobby';
  settings: Settings = { mode: 'friends', decks: DECKS.map((d) => d.id), rounds: 7, turns: 3 };
  /** friends mode: host rotation, fixed when the game starts */
  order: string[] = [];
  /** where in the order the current turn is */
  private turnAt = -1;
  subjectId?: string;
  /** voting modes: who the question is about */
  targetId?: string;
  /** name that goes in the question: the friends-mode host or the teased player (kept if they leave) */
  targetName?: string;
  truth?: string;
  matched = new Set<string>();
  /** optionId -> emoji -> player ids */
  reactions = new Map<string, Map<string, Set<string>>>();
  round = 0;
  question?: Question;
  used = new Set<string>();
  answers = new Map<string, string>();
  options: Option[] = [];
  votes = new Map<string, string>();
  gained: Record<string, number> = {};
  /** this round's "cut" cards: player id -> the wrong option removed for them */
  cuts = new Map<string, string>();
  /** this round's "bet" cards */
  bets = new Set<string>();
  /** whole-game tallies behind the end-of-game titles */
  stats = new Map<string, Stats>();
  deadline?: number;
  /** special cards still in hand; everyone starts with one of each */
  private hands = new Map<string, Record<Card, boolean>>();

  private handOf(id: string) {
    let h = this.hands.get(id);
    if (!h) this.hands.set(id, (h = newCards()));
    return h;
  }

  protected forget(id: string) {
    this.answers.delete(id);
    this.votes.delete(id);
    this.cuts.delete(id);
    this.bets.delete(id);
    this.hands.delete(id);
    const at = this.order.indexOf(id);
    if (at < 0) return;
    this.order.splice(at, 1);
    // keep our place, so nobody after them loses a turn
    if (at <= this.turnAt) this.turnAt -= 1;
  }

  // ---------- host controls ----------

  updateSettings(by: string, s: Partial<Settings>): Ack {
    if (by !== this.hostId) return { ok: false, error: 'เฉพาะหัวห้องเท่านั้นที่ปรับตั้งค่าได้' };
    if (this.phase !== 'lobby') return { ok: false, error: 'เกมเริ่มไปแล้ว' };
    if (Array.isArray(s.decks)) {
      const valid = s.decks.filter((d) => DECKS.some((x) => x.id === d));
      if (valid.length === 0) return { ok: false, error: 'เลือกอย่างน้อยหนึ่งชุดคำถาม' };
      this.settings.decks = valid;
    }
    if (typeof s.rounds === 'number') this.settings.rounds = Math.max(1, Math.min(20, Math.round(s.rounds)));
    if (typeof s.turns === 'number') this.settings.turns = Math.max(1, Math.min(5, Math.round(s.turns)));
    if (s.mode && (s.mode === 'classic' || Object.hasOwn(MODE_DECKS, s.mode))) this.settings.mode = s.mode;
    this.changed();
    return { ok: true };
  }

  start(by: string): Ack {
    if (by !== this.hostId) return { ok: false, error: 'เฉพาะหัวห้องเท่านั้นที่เริ่มเกมได้' };
    if (this.phase !== 'lobby') return { ok: false, error: 'เกมเริ่มไปแล้ว' };
    if (this.activePlayers().length < MIN_PLAYERS) return { ok: false, error: `ต้องมีผู้เล่นอย่างน้อย ${MIN_PLAYERS} คน (3 คนขึ้นไปสนุกกว่า)` };
    if (this.isVoting && this.activePlayers().length < MIN_VOTING) return { ok: false, error: `โหมดนี้ต้องมีผู้เล่นอย่างน้อย ${MIN_VOTING} คน` };
    for (const p of this.players.values()) p.score = 0;
    this.hands.clear();
    this.stats.clear();
    this.round = 0;
    this.order = this.activePlayers().map((p) => p.id);
    this.turnAt = -1;
    this.nextRound();
    return { ok: true };
  }

  /** Host taps "next": reveal -> scores -> next question (or final). Also skips timers. */
  advance(by: string): Ack {
    if (by !== this.hostId) return { ok: false, error: 'เฉพาะหัวห้องเท่านั้นที่ทำได้' };
    switch (this.phase) {
      case 'answer':
        if (this.isFriends && !this.truth) this.skipRound();
        else this.startVote();
        break;
      case 'vote':
        this.startReveal();
        break;
      case 'reveal':
        this.setPhase(this.round >= this.totalRounds ? 'final' : 'scores');
        break;
      case 'scores':
        this.nextRound();
        break;
      case 'final':
        this.round = 0;
        for (const p of this.players.values()) p.score = 0;
        this.setPhase('lobby');
        break;
      default:
        return { ok: false, error: 'ไม่มีอะไรให้ข้าม' };
    }
    return { ok: true };
  }

  // ---------- rounds ----------

  private setPhase(phase: Phase, ms?: number) {
    clearTimeout(this.timer);
    this.phase = phase;
    this.deadline = ms ? Date.now() + ms : undefined;
    if (ms) {
      this.timer = setTimeout(() => {
        if (this.phase === 'answer') {
          // friends mode can't vote until the round's host has answered: keep waiting
          if (this.isFriends && !this.truth) {
            this.deadline = undefined;
            this.changed();
          } else this.startVote();
        }
        else if (this.phase === 'vote') this.startReveal();
      }, ms);
    }
    this.changed();
  }

  /** One player per round answers truthfully and the others guess. These modes differ only in their questions. */
  get isFriends() {
    return modeInfo(this.settings.mode).kind === 'guess';
  }

  /** No right answer: everyone writes and votes for a favourite. Each question names one player, in turn. */
  get isVoting() {
    return modeInfo(this.settings.mode).kind === 'vote';
  }

  get totalRounds() {
    return this.isFriends || this.settings.mode === 'tease' ? Math.max(1, this.order.length) * this.settings.turns : this.settings.rounds;
  }

  /** The turns still to come: a full loop of the order (at least 4 turns), or fewer near the end. */
  private upNext() {
    const n = this.order.length;
    const count = n ? Math.max(0, Math.min(Math.max(n, 4), this.totalRounds - this.round)) : 0;
    return Array.from({ length: count }, (_, i) => this.order[(this.turnAt + 1 + i) % n]);
  }

  private skipRound() {
    this.options = [];
    this.gained = {};
    this.setPhase(this.round >= this.totalRounds ? 'final' : 'scores');
  }

  private pickQuestion(): Question {
    const deck = MODE_DECKS[this.settings.mode];
    const pool = deck
      ? deck.questions
      : DECKS.filter((d) => this.settings.decks.includes(d.id)).flatMap((d) => d.questions);
    let fresh = pool.filter((q) => !this.used.has(q.id));
    if (fresh.length === 0) {
      pool.forEach((q) => this.used.delete(q.id));
      fresh = pool;
    }
    const q = fresh[Math.floor(Math.random() * fresh.length)];
    this.used.add(q.id);
    return q;
  }

  private nextRound() {
    this.round += 1;
    this.question = this.pickQuestion();
    this.turnAt = this.order.length ? (this.turnAt + 1) % this.order.length : -1;
    const turn = this.order[this.turnAt];
    this.subjectId = this.isFriends ? turn : undefined;
    this.targetId = this.isVoting ? turn : undefined;
    const named = this.subjectId ?? this.targetId;
    this.targetName = named && this.players.get(named)?.name;
    this.truth = undefined;
    this.matched.clear();
    this.reactions.clear();
    this.answers.clear();
    this.votes.clear();
    this.cuts.clear();
    this.bets.clear();
    this.options = [];
    this.gained = {};
    this.setPhase('answer', ANSWER_MS);
  }

  submitAnswer(id: string, raw: string): Ack {
    if (this.phase !== 'answer' || !this.question) return { ok: false, error: 'หมดเวลาส่งคำตอบแล้ว' };
    if (!this.players.has(id)) return { ok: false, error: 'คุณไม่ได้อยู่ในห้องนี้' };
    const text = cleanInput(raw, 60);
    if (!text) return { ok: false, error: 'พิมพ์คำตอบเนียน ๆ ก่อนสิ' };
    if (this.isVoting || this.isFriends) {
      if (id === this.subjectId) this.truth = text;
      else this.answers.set(id, text);
      this.checkAllDone();
      this.changed();
      return { ok: true };
    }
    const n = normalize(text);
    const truths = [this.question.answer, ...(this.question.alts ?? [])].map(normalize);
    if (truths.includes(n)) {
      return { ok: false, error: 'นั่นคือคำตอบจริงเลย! ลองแต่งคำตอบหลอกแทนนะ' };
    }
    this.answers.set(id, text);
    this.checkAllDone();
    this.changed();
    return { ok: true };
  }

  private startVote() {
    if (!this.question) return;
    if (this.isVoting && this.answers.size === 0) return this.skipRound();
    const truthText = this.isFriends ? this.truth ?? '' : this.question.answer;
    const truthKey = normalize(truthText);
    const byText = new Map<string, Option>();
    for (const [pid, text] of this.answers) {
      const key = normalize(text);
      if (this.isFriends && key === truthKey) {
        // wrote exactly what the host wrote: they clearly know their friend
        this.matched.add(pid);
        continue;
      }
      const opt = byText.get(key);
      if (opt) opt.authors.push(pid);
      else byText.set(key, { id: '', text, isTruth: false, authors: [pid] });
    }
    if (this.isFriends) {
      const decoy = shuffle(this.question.bot ?? []).find((b) => {
        const k = normalize(b);
        return k !== truthKey && !byText.has(k);
      });
      if (decoy) byText.set(normalize(decoy), { id: '', text: decoy, isTruth: false, isBot: true, authors: [BOT_ID] });
    }
    const truth: Option[] = this.isVoting ? [] : [{ id: '', text: truthText, isTruth: true, authors: [] }];
    const all = shuffle([...byText.values(), ...truth]);
    all.forEach((o, i) => (o.id = `o${i}`));
    this.options = all;
    this.setPhase('vote', VOTE_MS);
  }

  vote(id: string, optionId: string): Ack {
    if (this.phase !== 'vote') return { ok: false, error: 'หมดเวลาโหวตแล้ว' };
    if (!this.players.has(id)) return { ok: false, error: 'คุณไม่ได้อยู่ในห้องนี้' };
    if (id === this.subjectId) return { ok: false, error: 'คุณเป็น host ตานี้ รอเพื่อน ๆ ทายนะ' };
    if (this.matched.has(id)) return { ok: false, error: 'คุณตอบตรงกับ host แล้ว ได้คะแนนไปเลย!' };
    const opt = this.options.find((o) => o.id === optionId);
    if (!opt) return { ok: false, error: 'ไม่มีคำตอบนี้' };
    if (opt.authors.includes(id)) return { ok: false, error: 'โหวตคำตอบของตัวเองไม่ได้นะ!' };
    if (this.cuts.get(id) === optionId) return { ok: false, error: 'ข้อนี้โดนการ์ดตัดออกไปแล้ว' };
    this.votes.set(id, optionId);
    this.checkAllDone();
    this.changed();
    return { ok: true };
  }

  /** Play a special card while voting. "cut" is final; "bet" can be taken back until the reveal. */
  playCard(id: string, card: string): Ack {
    if (this.isVoting) return { ok: false, error: 'โหมดนี้ไม่มีการ์ดพิเศษ' };
    if (this.phase !== 'vote') return { ok: false, error: 'ใช้การ์ดได้ตอนโหวตเท่านั้น' };
    if (!this.players.has(id) || !this.voterIds().includes(id)) return { ok: false, error: 'ตานี้คุณไม่ได้โหวต เก็บการ์ดไว้ใช้ตาอื่นนะ' };
    if (card !== 'cut' && card !== 'bet') return { ok: false, error: 'ไม่มีการ์ดนี้' };
    const hand = this.handOf(id);
    if (!hand[card]) return { ok: false, error: 'คุณใช้การ์ดนี้ไปแล้ว' };
    if (card === 'bet') {
      if (!this.bets.delete(id)) this.bets.add(id);
    } else {
      const wrong = this.options.filter((o) => !o.isTruth && !o.authors.includes(id));
      if (wrong.length === 0) return { ok: false, error: 'ตานี้ไม่มีคำตอบผิดให้ตัด เก็บการ์ดไว้ก่อนนะ' };
      const cut = shuffle(wrong)[0];
      hand.cut = false;
      this.cuts.set(id, cut.id);
      if (this.votes.get(id) === cut.id) this.votes.delete(id);
    }
    this.changed();
    return { ok: true };
  }

  /** Toggle an emoji on a revealed answer. */
  react(id: string, optionId: string, emoji: string): Ack {
    if (this.phase !== 'reveal') return { ok: false, error: 'กดอีโมจิได้ตอนเฉลยเท่านั้น' };
    if (!this.players.has(id) || !REACTIONS.includes(emoji)) return { ok: false, error: 'กดไม่ได้' };
    const opt = this.options.find((o) => o.id === optionId);
    if (!opt) return { ok: false, error: 'ไม่มีคำตอบนี้' };
    if (opt.authors.includes(id) || (opt.isTruth && id === this.subjectId)) {
      return { ok: false, error: 'กดอีโมจิให้คำตอบของตัวเองไม่ได้นะ' };
    }
    let byEmoji = this.reactions.get(optionId);
    if (!byEmoji) this.reactions.set(optionId, (byEmoji = new Map()));
    let who = byEmoji.get(emoji);
    if (!who) byEmoji.set(emoji, (who = new Set()));
    if (who.has(id)) who.delete(id);
    else who.add(id);
    this.changed();
    return { ok: true };
  }

  private startReveal() {
    const gained: Record<string, number> = {};
    const add = (pid: string, pts: number) => {
      if (!this.players.has(pid)) return;
      gained[pid] = (gained[pid] ?? 0) + pts;
    };
    const found = (pid: string) => {
      const f = this.statsOf(pid).found;
      const about = this.subjectId ?? '';
      f.set(about, (f.get(about) ?? 0) + 1);
    };
    for (const pid of this.matched) {
      add(pid, POINTS_TRUTH);
      found(pid);
    }
    for (const [voter, optId] of this.votes) {
      const opt = this.options.find((o) => o.id === optId);
      if (!opt) continue;
      if (this.isVoting) {
        for (const a of opt.authors) {
          add(a, POINTS_LOVED);
          const loved = this.statsOf(a).loved;
          loved.set(voter, (loved.get(voter) ?? 0) + 1);
        }
        continue;
      }
      if (opt.isTruth) found(voter);
      else {
        this.statsOf(voter).fooled += 1;
        for (const a of opt.authors) if (a !== BOT_ID && a !== voter) this.statsOf(a).fooledOthers += 1;
      }
      const bet = this.bets.has(voter);
      if (opt.isTruth) add(voter, bet ? POINTS_TRUTH * 2 : POINTS_TRUTH);
      else if (bet) add(voter, -BET_LOSS);
      if (!opt.isTruth) opt.authors.filter((a) => a !== voter).forEach((a) => add(a, POINTS_FOOL));
    }
    if (this.isVoting) for (const o of this.favourites()) for (const a of o.authors) this.statsOf(a).tops += 1;
    for (const pid of [...this.bets]) {
      // no vote, no bet: the card goes back to the player's hand
      if (this.votes.has(pid)) this.handOf(pid).bet = false;
      else this.bets.delete(pid);
    }
    for (const [pid, pts] of Object.entries(gained)) this.players.get(pid)!.score += pts;
    this.gained = gained;
    this.setPhase('reveal');
  }

  /** voting modes: the answers with the most votes (none if nobody voted) */
  private favourites(): Option[] {
    const count = (o: Option) => [...this.votes.values()].filter((v) => v === o.id).length;
    const most = Math.max(0, ...this.options.map(count));
    return most ? this.options.filter((o) => count(o) === most) : [];
  }

  private statsOf(id: string): Stats {
    let s = this.stats.get(id);
    if (!s) this.stats.set(id, (s = { found: new Map(), fooled: 0, fooledOthers: 0, loved: new Map(), tops: 0 }));
    return s;
  }

  private awards(): Award[] {
    const ids = [...this.players.keys()];
    const list: Award[] = [];
    const best = (entries: { who: string[]; n: number }[]) => {
      const n = Math.max(0, ...entries.map((e) => e.n));
      return { n, winners: n ? entries.filter((e) => e.n === n).map((e) => e.who) : [] };
    };
    const give = (award: Omit<Award, 'detail' | 'winners'>, detail: (n: number) => string, entries: { who: string[]; n: number }[]) => {
      const { n, winners } = best(entries);
      if (n) list.push({ ...award, detail: detail(n), winners });
    };
    const each = (count: (s: Stats) => number) => ids.map((id) => ({ who: [id], n: count(this.statsOf(id)) }));
    const totalFound = (s: Stats) => [...s.found.values()].reduce((a, b) => a + b, 0);

    if (this.isVoting) {
      const sum = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);
      give({ id: 'loved', emoji: '😂', title: 'ขวัญใจมุกฮา' }, (n) => `ได้โหวตรวม ${n} ครั้ง`, each((s) => sum(s.loved)));
      give({ id: 'top', emoji: '🔥', title: 'เจ้าของมุกเด็ด' }, (n) => `มุกได้ที่ 1 ของตา ${n} ครั้ง`, each((s) => s.tops));
      const fans = ids.flatMap((a, i) =>
        ids.slice(i + 1).map((b) => ({
          who: [a, b],
          n: (this.statsOf(a).loved.get(b) ?? 0) + (this.statsOf(b).loved.get(a) ?? 0),
        })),
      );
      give({ id: 'fans', emoji: '💞', title: 'คู่ฮาเส้นเดียวกัน' }, (n) => `โหวตให้กันรวม ${n} ครั้ง`, fans);
      return list;
    }

    if (this.isFriends) give({ id: 'knows', emoji: '🫶', title: 'รู้ใจเพื่อนที่สุด' }, (n) => `ทายใจเพื่อนถูก ${n} ครั้ง`, each(totalFound));
    else give({ id: 'knows', emoji: '🎯', title: 'ตาแหลมที่สุด' }, (n) => `หาคำตอบจริงเจอ ${n} ครั้ง`, each(totalFound));
    give({ id: 'liar', emoji: '🎭', title: 'จอมหลอก' }, (n) => `หลอกเพื่อนสำเร็จ ${n} ครั้ง`, each((s) => s.fooledOthers));
    give({ id: 'fooled', emoji: '🙈', title: 'โดนหลอกบ่อยสุด' }, (n) => `หลงเชื่อไป ${n} ครั้ง`, each((s) => s.fooled));
    // with two players there is only one possible pair
    if (this.isFriends && ids.length > 2) {
      const pairs = ids.flatMap((a, i) =>
        ids.slice(i + 1).map((b) => ({
          who: [a, b],
          n: (this.statsOf(a).found.get(b) ?? 0) + (this.statsOf(b).found.get(a) ?? 0),
        })),
      );
      give({ id: 'pair', emoji: '💞', title: 'คู่ที่รู้จักกันดีที่สุด' }, (n) => `ทายใจกันถูกรวม ${n} ครั้ง`, pairs);
    }
    return list;
  }

  protected checkAllDone() {
    const active = this.activePlayers();
    if (active.length === 0) return;
    const writers = active.filter((p) => p.id !== this.subjectId);
    const answersIn = writers.every((p) => this.answers.has(p.id)) && (!this.isFriends || !!this.truth);
    if (this.phase === 'answer' && answersIn) {
      // defer so the triggering submit's ack/state goes out first
      setTimeout(() => this.phase === 'answer' && this.startVote(), 600);
    } else if (this.phase === 'vote' && this.allVoted()) {
      // check again when it fires: a "cut" card can take a vote back in the meantime
      setTimeout(() => this.phase === 'vote' && this.allVoted() && this.startReveal(), 600);
    }
  }

  private allVoted() {
    return this.voterIds().every((id) => this.votes.has(id));
  }

  private voterIds() {
    return this.activePlayers()
      .map((p) => p.id)
      .filter((id) => id !== this.subjectId && !this.matched.has(id))
      // voting modes: someone whose own answer is the only one has nothing to vote for
      .filter((id) => !this.isVoting || this.options.some((o) => !o.authors.includes(id)));
  }

  // ---------- views ----------

  viewFor(you: string): ClientState {
    const players = this.publicPlayers((id) => ({
      submitted: this.answers.has(id) || (id === this.subjectId && !!this.truth),
      voted: this.votes.has(id),
    }));
    const state: ClientState = {
      game: this.game,
      code: this.code,
      phase: this.phase,
      you,
      hostId: this.hostId,
      players,
      settings: this.settings,
      decks: DECKS.map((d) => ({ id: d.id, name: d.name, emoji: d.emoji, description: d.description, count: d.questions.length })),
      round: this.round,
      totalRounds: this.totalRounds,
      subjectId: this.subjectId,
      targetId: this.targetId,
      targetName: this.targetName,
      myCards: { ...(this.hands.get(you) ?? newCards()) },
    };
    if ((this.isFriends || this.isVoting) && this.phase !== 'lobby' && this.phase !== 'final') state.upNext = this.upNext();
    if (this.deadline) state.timeLeft = Math.max(0, this.deadline - Date.now());
    if (this.phase !== 'lobby' && this.question) {
      state.prompt = this.question.prompt;
      state.deckName = MODE_DECKS[this.settings.mode]?.name ?? findDeckName(this.question.id);
      state.pic = ALL_PICS[this.question.id];
      state.myAnswer = you === this.subjectId ? this.truth : this.answers.get(you);
    }
    if (this.phase === 'vote') {
      state.options = this.options.map((o) => ({ id: o.id, text: o.text, mine: o.authors.includes(you), cut: this.cuts.get(you) === o.id }));
      state.myBet = this.bets.has(you);
      state.myVote = this.votes.get(you);
      state.voters = this.voterIds();
      state.matched = [...this.matched];
    }
    if (this.phase === 'reveal' || this.phase === 'scores' || this.phase === 'final') {
      const voters = (oid: string) => [...this.votes].filter(([, v]) => v === oid).map(([pid]) => pid);
      const favourites = this.isVoting ? this.favourites() : [];
      const reveal: RevealOption[] = this.options.map((o) => ({
        id: o.id,
        text: o.text,
        isTruth: o.isTruth,
        isBot: o.isBot,
        top: favourites.includes(o),
        authors: o.authors,
        voters: voters(o.id),
        reactions: REACTIONS.map((emoji) => {
          const who = this.reactions.get(o.id)?.get(emoji);
          return { emoji, count: who?.size ?? 0, mine: !!who?.has(you) };
        }),
      }));
      // fakes first (most votes last for drama), truth at the very end
      reveal.sort((a, b) => Number(a.isTruth) - Number(b.isTruth) || a.voters.length - b.voters.length);
      state.reveal = reveal;
      state.gained = this.gained;
      state.bets = [...this.bets];
      if (this.phase === 'final') state.awards = this.awards();
      state.myVote = this.votes.get(you);
      state.matched = [...this.matched];
    }
    return state;
  }
}

const ROOMS: Record<GameId, new (code: string, onChange: (room: BaseRoom) => void) => BaseRoom> = {
  jurgun: Room,
  spy: SpyRoom,
  dream: DreamRoom,
  word: WordRoom,
  tea: TeaRoom,
};

export const isGame = (g: unknown): g is GameId => typeof g === 'string' && Object.hasOwn(ROOMS, g);

export class RoomManager {
  rooms = new Map<string, BaseRoom>();
  constructor(private onChange: (room: BaseRoom) => void) {
    setInterval(() => this.sweep(), 60_000).unref?.();
  }

  create(game: GameId = 'jurgun'): BaseRoom {
    // 4-digit numeric code, easy to type on any phone keyboard
    let code = '';
    do {
      code = String(Math.floor(Math.random() * 10_000)).padStart(4, '0');
    } while (this.rooms.has(code));
    const room = new ROOMS[game](code, this.onChange);
    this.rooms.set(code, room);
    return room;
  }

  get(code: string) {
    return this.rooms.get(String(code ?? '').trim().toUpperCase());
  }

  /** Drop rooms nobody has been connected to for 30 minutes. */
  sweep() {
    const cutoff = Date.now() - 30 * 60_000;
    for (const [code, room] of this.rooms) {
      if (room.isEmpty && room.lastActive < cutoff) {
        room.dispose();
        this.rooms.delete(code);
      }
    }
  }
}
