import { DECKS, FRIEND_DECK, findDeckName, type Question } from './decks';
import { cleanInput, normalize } from './text';
import { PICS } from './pics';
import type { Ack, ClientState, Phase, PublicPlayer, RevealOption, Settings } from './types';

export const ANSWER_MS = 90_000;
export const VOTE_MS = 45_000;
export const POINTS_TRUTH = 1000;
export const POINTS_FOOL = 500;
export const MAX_PLAYERS = 12;
export const MIN_PLAYERS = 2;
export const BOT_ID = 'bot';
export const REACTIONS = ['😂', '🤯', '👏', '🙈', '🔥'];

const COLORS = ['#ff6b6b', '#ffd93d', '#6bcB77', '#4d96ff', '#c77dff', '#ff9f1c', '#2ec4b6', '#f15bb5', '#9bdeac', '#ffafcc', '#a0c4ff', '#e9c46a'];

interface Player {
  id: string;
  name: string;
  score: number;
  connected: boolean;
  color: string;
}

interface Option {
  id: string;
  text: string;
  isTruth: boolean;
  isBot?: boolean;
  authors: string[];
}

function shuffle<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export class Room {
  hostId = '';
  players = new Map<string, Player>();
  phase: Phase = 'lobby';
  settings: Settings = { mode: 'classic', decks: DECKS.map((d) => d.id), rounds: 7, turns: 3 };
  /** friends mode: host rotation, fixed when the game starts */
  order: string[] = [];
  subjectId?: string;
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
  deadline?: number;
  lastActive = Date.now();
  private timer?: ReturnType<typeof setTimeout>;

  constructor(public code: string, private onChange: (room: Room) => void) {}

  private changed() {
    this.lastActive = Date.now();
    this.onChange(this);
  }

  // ---------- players ----------

  join(id: string, rawName: string): Ack {
    const existing = this.players.get(id);
    if (existing) {
      existing.connected = true;
      if (!this.connectedHost()) this.hostId = id;
      this.changed();
      return { ok: true, code: this.code };
    }
    const name = cleanInput(rawName, 16);
    if (!name) return { ok: false, error: 'ตั้งชื่อก่อนนะ' };
    if (this.players.size >= MAX_PLAYERS) return { ok: false, error: 'ห้องนี้เต็มแล้ว' };
    if ([...this.players.values()].some((p) => p.name.toLowerCase() === name.toLowerCase())) {
      return { ok: false, error: 'มีคนในห้องใช้ชื่อนี้แล้ว' };
    }
    const used = new Set([...this.players.values()].map((p) => p.color));
    const color = COLORS.find((c) => !used.has(c)) ?? COLORS[this.players.size % COLORS.length];
    this.players.set(id, { id, name, score: 0, connected: true, color });
    if (!this.hostId || !this.connectedHost()) this.hostId = id;
    this.changed();
    return { ok: true, code: this.code };
  }

  disconnect(id: string) {
    const p = this.players.get(id);
    if (!p) return;
    p.connected = false;
    if (this.hostId === id) {
      const next = [...this.players.values()].find((q) => q.connected);
      if (next) this.hostId = next.id;
    }
    this.checkAllDone();
    this.changed();
  }

  /** Remove a player for good (they left, or the host kicked them). */
  remove(id: string) {
    if (!this.players.delete(id)) return;
    this.answers.delete(id);
    this.votes.delete(id);
    this.order = this.order.filter((p) => p !== id);
    if (this.hostId === id) {
      const next = [...this.players.values()].find((q) => q.connected) ?? [...this.players.values()][0];
      this.hostId = next?.id ?? '';
    }
    this.checkAllDone();
    this.changed();
  }

  kick(by: string, target: string): Ack {
    if (by !== this.hostId) return { ok: false, error: 'เฉพาะหัวห้องเท่านั้นที่ทำได้' };
    if (by === target) return { ok: false, error: 'เตะตัวเองออกไม่ได้นะ' };
    this.remove(target);
    return { ok: true };
  }

  get isEmpty() {
    return ![...this.players.values()].some((p) => p.connected);
  }

  private connectedHost() {
    const h = this.players.get(this.hostId);
    return h?.connected ? h : undefined;
  }

  private activePlayers() {
    return [...this.players.values()].filter((p) => p.connected);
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
    if (s.mode === 'classic' || s.mode === 'friends') this.settings.mode = s.mode;
    this.changed();
    return { ok: true };
  }

  start(by: string): Ack {
    if (by !== this.hostId) return { ok: false, error: 'เฉพาะหัวห้องเท่านั้นที่เริ่มเกมได้' };
    if (this.phase !== 'lobby') return { ok: false, error: 'เกมเริ่มไปแล้ว' };
    if (this.activePlayers().length < MIN_PLAYERS) return { ok: false, error: `ต้องมีผู้เล่นอย่างน้อย ${MIN_PLAYERS} คน (3 คนขึ้นไปสนุกกว่า)` };
    for (const p of this.players.values()) p.score = 0;
    this.round = 0;
    this.order = this.activePlayers().map((p) => p.id);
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

  get isFriends() {
    return this.settings.mode === 'friends';
  }

  get totalRounds() {
    return this.isFriends ? Math.max(1, this.order.length) * this.settings.turns : this.settings.rounds;
  }

  private skipRound() {
    this.options = [];
    this.gained = {};
    this.setPhase(this.round >= this.totalRounds ? 'final' : 'scores');
  }

  private pickQuestion(): Question {
    const pool = this.isFriends
      ? FRIEND_DECK.questions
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
    this.subjectId = this.isFriends && this.order.length ? this.order[(this.round - 1) % this.order.length] : undefined;
    this.truth = undefined;
    this.matched.clear();
    this.reactions.clear();
    this.answers.clear();
    this.votes.clear();
    this.options = [];
    this.gained = {};
    this.setPhase('answer', ANSWER_MS);
  }

  submitAnswer(id: string, raw: string): Ack {
    if (this.phase !== 'answer' || !this.question) return { ok: false, error: 'หมดเวลาส่งคำตอบแล้ว' };
    if (!this.players.has(id)) return { ok: false, error: 'คุณไม่ได้อยู่ในห้องนี้' };
    const text = cleanInput(raw, 60);
    if (!text) return { ok: false, error: 'พิมพ์คำตอบเนียน ๆ ก่อนสิ' };
    if (this.isFriends) {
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
    const all = shuffle([...byText.values(), { id: '', text: truthText, isTruth: true, authors: [] }]);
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
    this.votes.set(id, optionId);
    this.checkAllDone();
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
    for (const pid of this.matched) add(pid, POINTS_TRUTH);
    for (const [voter, optId] of this.votes) {
      const opt = this.options.find((o) => o.id === optId);
      if (!opt) continue;
      if (opt.isTruth) add(voter, POINTS_TRUTH);
      else opt.authors.filter((a) => a !== voter).forEach((a) => add(a, POINTS_FOOL));
    }
    for (const [pid, pts] of Object.entries(gained)) this.players.get(pid)!.score += pts;
    this.gained = gained;
    this.setPhase('reveal');
  }

  private checkAllDone() {
    const active = this.activePlayers();
    if (active.length === 0) return;
    const writers = active.filter((p) => p.id !== this.subjectId);
    const answersIn = writers.every((p) => this.answers.has(p.id)) && (!this.isFriends || !!this.truth);
    if (this.phase === 'answer' && answersIn) {
      // defer so the triggering submit's ack/state goes out first
      setTimeout(() => this.phase === 'answer' && this.startVote(), 600);
    } else if (this.phase === 'vote' && this.voterIds().every((id) => this.votes.has(id))) {
      setTimeout(() => this.phase === 'vote' && this.startReveal(), 600);
    }
  }

  private voterIds() {
    return this.activePlayers()
      .map((p) => p.id)
      .filter((id) => id !== this.subjectId && !this.matched.has(id));
  }

  dispose() {
    clearTimeout(this.timer);
  }

  // ---------- views ----------

  viewFor(you: string): ClientState {
    const players: PublicPlayer[] = [...this.players.values()].map((p) => ({
      id: p.id,
      name: p.name,
      score: p.score,
      connected: p.connected,
      color: p.color,
      submitted: this.answers.has(p.id) || (p.id === this.subjectId && !!this.truth),
      voted: this.votes.has(p.id),
    }));
    const state: ClientState = {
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
    };
    if (this.deadline) state.timeLeft = Math.max(0, this.deadline - Date.now());
    if (this.phase !== 'lobby' && this.question) {
      state.prompt = this.question.prompt;
      state.deckName = findDeckName(this.question.id);
      state.pic = PICS[this.question.id];
      state.myAnswer = you === this.subjectId ? this.truth : this.answers.get(you);
    }
    if (this.phase === 'vote') {
      state.options = this.options.map((o) => ({ id: o.id, text: o.text, mine: o.authors.includes(you) }));
      state.myVote = this.votes.get(you);
      state.voters = this.voterIds();
      state.matched = [...this.matched];
    }
    if (this.phase === 'reveal' || this.phase === 'scores' || this.phase === 'final') {
      const voters = (oid: string) => [...this.votes].filter(([, v]) => v === oid).map(([pid]) => pid);
      const reveal: RevealOption[] = this.options.map((o) => ({
        id: o.id,
        text: o.text,
        isTruth: o.isTruth,
        isBot: o.isBot,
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
      state.myVote = this.votes.get(you);
      state.matched = [...this.matched];
    }
    return state;
  }
}

export class RoomManager {
  rooms = new Map<string, Room>();
  constructor(private onChange: (room: Room) => void) {
    setInterval(() => this.sweep(), 60_000).unref?.();
  }

  create(): Room {
    // 4-digit numeric code, easy to type on any phone keyboard
    let code = '';
    do {
      code = String(Math.floor(Math.random() * 10_000)).padStart(4, '0');
    } while (this.rooms.has(code));
    const room = new Room(code, this.onChange);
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
