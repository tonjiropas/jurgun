import { BaseRoom, shuffle } from './room';
import { cleanInput } from './text';
import type { Ack, DreamCard, DreamPhase, DreamSettings, DreamState } from './types';

/** public/cards/1.webp to 300.webp, drawn by scripts/cards */
export const CARD_COUNT = 300;
export const HAND_SIZE = 6;
export const DREAM_MIN_PLAYERS = 3;
export const CLUE_MS = 150_000;
export const PICK_MS = 90_000;
export const DREAM_VOTE_MS = 75_000;
/** you found the storyteller's card */
export const POINTS_FOUND = 1000;
/** storyteller: some players found the card, but not all */
export const POINTS_TOLD = 1000;
/** for every player who chose your card by mistake */
export const POINTS_LURED = 500;

/**
 * ใบ้ฝัน: a picture-clue game. The storyteller hints at one of their cards; everyone else slips in a
 * card of their own that fits the hint, then the room looks for the storyteller's.
 */
export class DreamRoom extends BaseRoom {
  readonly game = 'dream';
  phase: DreamPhase = 'lobby';
  settings: DreamSettings = { turns: 2 };
  round = 0;
  private totalRounds = 0;
  private deck: number[] = [];
  private discard: number[] = [];
  /** Six places per player. A played card leaves a 0, and the next card drawn goes in that same place. */
  private hands = new Map<string, number[]>();
  /** the card each player drew this round to replace the one they played */
  private drawn = new Map<string, number>();
  /** how many times each player has told a story this game */
  private told = new Map<string, number>();
  /** this round's players and their names (kept if they leave) */
  private playing = new Map<string, string>();
  private tellerId = '';
  private clue = '';
  /** the card each player laid down this round: the storyteller first, then everyone else */
  private laid = new Map<string, number>();
  private table: { card: number; owner: string }[] = [];
  private votes = new Map<string, number>();
  private gained: Record<string, number> = {};
  private skipped = false;
  private deadline?: number;

  // ---------- host controls ----------

  updateSettings(by: string, s: Partial<DreamSettings>): Ack {
    if (by !== this.hostId) return { ok: false, error: 'เฉพาะหัวห้องเท่านั้นที่ปรับตั้งค่าได้' };
    if (this.phase !== 'lobby') return { ok: false, error: 'เกมเริ่มไปแล้ว' };
    if (Number.isFinite(s.turns)) this.settings.turns = Math.max(1, Math.min(4, Math.round(s.turns!)));
    this.changed();
    return { ok: true };
  }

  start(by: string): Ack {
    if (by !== this.hostId) return { ok: false, error: 'เฉพาะหัวห้องเท่านั้นที่เริ่มเกมได้' };
    if (this.phase !== 'lobby') return { ok: false, error: 'เกมเริ่มไปแล้ว' };
    if (!this.enough) return { ok: false, error: `ใบ้ฝันต้องมีผู้เล่นอย่างน้อย ${DREAM_MIN_PLAYERS} คน` };
    for (const p of this.players.values()) p.score = 0;
    this.round = 0;
    this.totalRounds = this.activePlayers().length * this.settings.turns;
    this.deck = shuffle(Array.from({ length: CARD_COUNT }, (_, i) => i + 1));
    this.discard = [];
    this.hands.clear();
    this.drawn.clear();
    this.told.clear();
    this.laid.clear();
    this.table = [];
    this.nextRound();
    return { ok: true };
  }

  /** Host taps "next": also skips a storyteller who is away, or stops waiting for the others. */
  advance(by: string): Ack {
    if (by !== this.hostId) return { ok: false, error: 'เฉพาะหัวห้องเท่านั้นที่ทำได้' };
    switch (this.phase) {
      case 'clue':
        this.skip();
        break;
      case 'pick':
        this.startVote();
        break;
      case 'vote':
        this.finish();
        break;
      case 'result':
        if (this.round >= this.totalRounds || !this.enough) this.setPhase('final');
        else this.nextRound();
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

  private get enough() {
    return this.activePlayers().length >= DREAM_MIN_PLAYERS;
  }

  // ---------- rounds ----------

  private setPhase(phase: DreamPhase, ms?: number, then?: () => void) {
    clearTimeout(this.timer);
    this.phase = phase;
    this.deadline = ms ? Date.now() + ms : undefined;
    if (ms && then) this.timer = setTimeout(then, ms);
    this.changed();
  }

  private draw(): number {
    if (this.deck.length === 0) {
      this.deck = shuffle(this.discard);
      this.discard = [];
    }
    return this.deck.pop()!;
  }

  /** Whoever here has told the fewest stories; the one who joined first if several have. */
  private nextTeller(told: Map<string, number>) {
    return this.activePlayers().reduce((a, b) => ((told.get(b.id) ?? 0) < (told.get(a.id) ?? 0) ? b : a)).id;
  }

  /** The turns still to come: a full loop of the players (at least 4 turns), or fewer near the end. */
  private upNext() {
    if (!this.enough) return [];
    const told = new Map(this.told);
    const count = Math.min(this.totalRounds - this.round, Math.max(this.activePlayers().length, 4));
    return Array.from({ length: Math.max(0, count) }, () => {
      const id = this.nextTeller(told);
      told.set(id, (told.get(id) ?? 0) + 1);
      return id;
    });
  }

  private nextRound() {
    this.discard.push(...this.laid.values());
    this.laid.clear();
    this.table = [];
    this.votes.clear();
    this.gained = {};
    this.clue = '';
    this.skipped = false;
    this.round += 1;

    const here = this.activePlayers();
    this.playing = new Map(here.map((p) => [p.id, p.name]));
    this.tellerId = this.nextTeller(this.told);
    this.told.set(this.tellerId, (this.told.get(this.tellerId) ?? 0) + 1);
    // everyone keeps the cards they didn't play, also while they are away (12 full hands are only 72 cards)
    this.drawn.clear();
    for (const id of this.playing.keys()) {
      const hand = this.hands.get(id);
      if (!hand) {
        this.hands.set(id, Array.from({ length: HAND_SIZE }, () => this.draw()));
        continue;
      }
      const gap = hand.indexOf(0);
      if (gap < 0) continue;
      hand[gap] = this.draw();
      this.drawn.set(id, hand[gap]);
    }
    this.setPhase('clue', CLUE_MS, () => this.skip());
  }

  private cardsOf(id: string) {
    return (this.hands.get(id) ?? []).filter((c) => c > 0);
  }

  private present() {
    return this.activePlayers().filter((p) => this.playing.has(p.id)).map((p) => p.id);
  }

  /** The storyteller chooses a card and says something about it. */
  tell(id: string, card: number, rawClue: string): Ack {
    if (this.phase !== 'clue') return { ok: false, error: 'ตอนนี้ไม่ใช่ช่วงใบ้' };
    if (id !== this.tellerId) return { ok: false, error: 'ตานี้คุณไม่ได้เป็นคนใบ้' };
    if (!this.hands.get(id)?.includes(card)) return { ok: false, error: 'เลือกการ์ดก่อนนะ' };
    const clue = cleanInput(rawClue, 80);
    if (!clue) return { ok: false, error: 'พิมพ์คำใบ้ก่อนนะ' };
    this.clue = clue;
    this.laid.set(id, card);
    this.setPhase('pick', PICK_MS, () => this.startVote());
    return { ok: true };
  }

  /** Everyone else chooses what to slip in. Can be changed until all are done. */
  pick(id: string, card: number): Ack {
    if (this.phase !== 'pick') return { ok: false, error: 'หมดเวลาเลือกการ์ดแล้ว' };
    if (id === this.tellerId) return { ok: false, error: 'คุณเป็นคนใบ้ รอเพื่อนเลือกนะ' };
    if (!this.playing.has(id)) return { ok: false, error: 'รอเล่นรอบหน้านะ' };
    if (!this.hands.get(id)!.includes(card)) return { ok: false, error: 'เลือกการ์ดก่อนนะ' };
    this.laid.set(id, card);
    this.checkAllDone();
    this.changed();
    return { ok: true };
  }

  private startVote() {
    // whoever didn't choose in time lays down whatever is on top
    for (const id of this.playing.keys()) {
      if (!this.laid.has(id)) this.laid.set(id, shuffle(this.hands.get(id)!)[0]);
    }
    for (const [id, card] of this.laid) {
      const hand = this.hands.get(id);
      if (hand) this.hands.set(id, hand.map((c) => (c === card ? 0 : c)));
    }
    this.table = shuffle([...this.laid].map(([owner, card]) => ({ card, owner })));
    this.votes.clear();
    this.setPhase('vote', DREAM_VOTE_MS, () => this.finish());
  }

  vote(id: string, choice: string): Ack {
    if (this.phase !== 'vote') return { ok: false, error: 'หมดเวลาทายแล้ว' };
    if (id === this.tellerId) return { ok: false, error: 'คุณเป็นคนใบ้ ห้ามบอกใครนะ' };
    if (!this.playing.has(id)) return { ok: false, error: 'รอเล่นรอบหน้านะ' };
    const chosen = this.table.find((t) => t.card === Number(choice));
    if (!chosen) return { ok: false, error: 'ไม่มีการ์ดใบนี้' };
    if (chosen.owner === id) return { ok: false, error: 'ใบนี้ของคุณเอง เลือกใบอื่นนะ' };
    this.votes.set(id, chosen.card);
    this.checkAllDone();
    this.changed();
    return { ok: true };
  }

  private finish() {
    const gained: Record<string, number> = {};
    const add = (id: string, pts: number) => {
      const p = this.players.get(id);
      if (!p) return;
      p.score += pts;
      gained[id] = (gained[id] ?? 0) + pts;
    };
    let found = 0;
    for (const [voter, card] of this.votes) {
      const { owner } = this.table.find((t) => t.card === card)!;
      if (owner === this.tellerId) {
        found += 1;
        add(voter, POINTS_FOUND);
      } else add(owner, POINTS_LURED);
    }
    if (found > 0 && found < this.votes.size) add(this.tellerId, POINTS_TOLD);
    this.gained = gained;
    this.setPhase('result');
  }

  /** The storyteller is away or left: no points this round. */
  private skip() {
    // before the vote the cards laid down are still in their owners' hands
    if (this.phase !== 'vote') this.laid.clear();
    this.skipped = true;
    this.table = [];
    this.gained = {};
    this.setPhase('result');
  }

  // ---------- players coming and going ----------

  protected forget(id: string) {
    this.discard.push(...this.cardsOf(id));
    this.hands.delete(id);
    this.drawn.delete(id);
    this.told.delete(id);
    if (!this.playing.has(id)) return;
    if (this.phase === 'clue' || this.phase === 'pick' || this.phase === 'vote') {
      this.votes.delete(id);
      // cards already on the table stay there; before that, theirs is simply not laid
      if (this.phase !== 'vote') {
        this.playing.delete(id);
        this.laid.delete(id);
      }
      if (id === this.tellerId || [...this.playing.keys()].filter((p) => this.players.has(p)).length < DREAM_MIN_PLAYERS) this.skip();
    }
  }

  private allDone() {
    const others = this.present().filter((id) => id !== this.tellerId);
    if (others.length === 0) return false;
    return others.every((id) => (this.phase === 'pick' ? this.laid.has(id) : this.votes.has(id)));
  }

  protected checkAllDone() {
    const { round, phase } = this;
    if ((phase !== 'pick' && phase !== 'vote') || !this.allDone()) return;
    // defer so the last choice shows up first
    setTimeout(() => {
      if (this.phase !== phase || this.round !== round || !this.allDone()) return;
      if (phase === 'pick') this.startVote();
      else this.finish();
    }, 600);
  }

  // ---------- views ----------

  viewFor(you: string): DreamState {
    const { phase } = this;
    const inRound = phase !== 'lobby' && phase !== 'final';
    const state: DreamState = {
      game: this.game,
      code: this.code,
      phase,
      you,
      hostId: this.hostId,
      players: this.publicPlayers((id) => ({ submitted: this.laid.has(id), voted: this.votes.has(id) })),
      settings: this.settings,
      round: this.round,
      totalRounds: this.totalRounds || this.activePlayers().length * this.settings.turns,
      playing: inRound ? [...this.playing.keys()].filter((id) => this.players.has(id)) : [],
      hand: inRound && this.playing.has(you) ? this.cardsOf(you) : [],
    };
    if (this.deadline) state.timeLeft = Math.max(0, this.deadline - Date.now());
    if (!inRound) return state;
    state.upNext = this.upNext();
    state.tellerId = this.tellerId;
    state.tellerName = this.playing.get(this.tellerId) ?? this.players.get(this.tellerId)?.name;
    state.clue = this.clue || undefined;
    state.newCard = this.drawn.get(you);
    state.myCard = this.laid.get(you);
    state.myVote = this.votes.get(you);
    if (phase === 'vote') state.table = this.table.map(({ card, owner }): DreamCard => ({ card, mine: owner === you }));
    if (phase === 'result') {
      state.skipped = this.skipped;
      state.gained = this.gained;
      state.table = this.table.map(({ card, owner }): DreamCard => ({
        card,
        mine: owner === you,
        ownerId: owner,
        ownerName: this.playing.get(owner),
        voters: [...this.votes].filter(([, c]) => c === card).map(([v]) => v),
      }));
    }
    return state;
  }
}
