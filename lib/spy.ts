import { PLACES, type Place } from './places';
import { BaseRoom, shuffle } from './room';
import type { Ack, SpyEnd, SpyPhase, SpyResult, SpySecret, SpySettings, SpyState } from './types';

export const SPY_MIN_PLAYERS = 3;
export const SPY_VOTE_MS = 60_000;
/** the room catches the spy: for everyone else, plus the same again for those who voted for them */
export const POINTS_CAUGHT = 500;
/** the spy is not voted out */
export const POINTS_ESCAPED = 1000;
/** the spy works out the place */
export const POINTS_GUESSED = 1500;

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(n)));

/**
 * สายลับอยู่ไหน. Everyone gets the same secret place except one spy. Players question each other out loud,
 * taking turns to ask while the clock runs, then vote on who the spy is. The spy may stop the clock once to name the place.
 */
export class SpyRoom extends BaseRoom {
  readonly game = 'spy';
  phase: SpyPhase = 'lobby';
  settings: SpySettings = { rounds: 5, minutes: 6 };
  round = 0;
  private place?: Place;
  private usedPlaces = new Set<string>();
  /** this round's players and their jobs; the spy's is empty */
  private jobs = new Map<string, string>();
  private spyId = '';
  private spyName = '';
  /** the asking circle, starting with the first asker; it says nothing about who the spy is */
  private order: string[] = [];
  private starterId?: string;
  private askerId?: string;
  private turn = 0;
  /** who has already asked first this game */
  private started = new Set<string>();
  private ready = new Set<string>();
  private votes = new Map<string, string>();
  private result?: SpyResult;
  private gained: Record<string, number> = {};
  private deadline?: number;

  // ---------- host controls ----------

  updateSettings(by: string, s: Partial<SpySettings>): Ack {
    if (by !== this.hostId) return { ok: false, error: 'เฉพาะหัวห้องเท่านั้นที่ปรับตั้งค่าได้' };
    if (this.phase !== 'lobby') return { ok: false, error: 'เกมเริ่มไปแล้ว' };
    if (Number.isFinite(s.rounds)) this.settings.rounds = clamp(s.rounds!, 1, 15);
    if (Number.isFinite(s.minutes)) this.settings.minutes = clamp(s.minutes!, 2, 12);
    this.changed();
    return { ok: true };
  }

  start(by: string): Ack {
    if (by !== this.hostId) return { ok: false, error: 'เฉพาะหัวห้องเท่านั้นที่เริ่มเกมได้' };
    if (this.phase !== 'lobby') return { ok: false, error: 'เกมเริ่มไปแล้ว' };
    if (!this.enough) return { ok: false, error: `สายลับอยู่ไหน ต้องมีผู้เล่นอย่างน้อย ${SPY_MIN_PLAYERS} คน` };
    for (const p of this.players.values()) p.score = 0;
    this.round = 0;
    this.started.clear();
    this.nextRound();
    return { ok: true };
  }

  /** Host taps "next": also ends the question time or the vote early. */
  advance(by: string): Ack {
    if (by !== this.hostId) return { ok: false, error: 'เฉพาะหัวห้องเท่านั้นที่ทำได้' };
    switch (this.phase) {
      case 'talk':
        this.startVote();
        break;
      case 'vote':
        this.countVotes();
        break;
      case 'result':
        if (this.round >= this.settings.rounds || !this.enough) this.setPhase('final');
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
    return this.activePlayers().length >= SPY_MIN_PLAYERS;
  }

  // ---------- rounds ----------

  private setPhase(phase: SpyPhase, ms?: number, then?: () => void) {
    clearTimeout(this.timer);
    this.phase = phase;
    this.deadline = ms ? Date.now() + ms : undefined;
    if (ms && then) this.timer = setTimeout(then, ms);
    this.changed();
  }

  private nextRound() {
    this.round += 1;
    let fresh = PLACES.filter((p) => !this.usedPlaces.has(p.name));
    if (fresh.length === 0) {
      this.usedPlaces.clear();
      fresh = PLACES;
    }
    this.place = shuffle(fresh)[0];
    this.usedPlaces.add(this.place.name);

    const ids = shuffle(this.activePlayers().map((p) => p.id));
    this.spyId = ids[0];
    this.spyName = this.players.get(this.spyId)!.name;
    const jobs = shuffle(this.place.jobs);
    this.jobs = new Map(ids.map((id, i) => [id, i === 0 ? '' : jobs[i % jobs.length]]));
    const circle = shuffle(ids);
    let first = circle.findIndex((id) => !this.started.has(id));
    if (first < 0) {
      // everyone has had a go; still not the same player twice in a row
      this.started.clear();
      first = Math.max(0, circle.findIndex((id) => id !== this.starterId));
    }
    this.order = [...circle.slice(first), ...circle.slice(0, first)];
    this.starterId = this.askerId = this.order[0];
    this.started.add(this.order[0]);
    this.turn = 1;
    this.ready.clear();
    this.votes.clear();
    this.result = undefined;
    this.gained = {};
    this.setPhase('talk', this.settings.minutes * 60_000, () => this.startVote());
  }

  /** Players of this round who are here now. */
  private present() {
    return this.activePlayers().filter((p) => this.jobs.has(p.id)).map((p) => p.id);
  }

  /** More than half of the round's players. */
  private get readyNeeded() {
    return Math.floor(this.present().length / 2) + 1;
  }

  /** Who comes after this player in the circle. People whose phone is locked are still in the room, so they keep their place. */
  private after(id: string) {
    return this.order[(this.order.indexOf(id) + 1) % this.order.length];
  }

  /** The question was answered: the next player in the circle asks, whoever was questioned. */
  nextAsker(id: string, turn: number): Ack {
    if (this.phase !== 'talk') return { ok: false, error: 'ตอนนี้ไม่ใช่ช่วงถามตอบ' };
    if (!this.askerId || turn !== this.turn) return { ok: false, error: 'ไปคนต่อไปแล้ว' };
    if (id !== this.askerId && id !== this.after(this.askerId) && id !== this.hostId) return { ok: false, error: 'รอคนที่กำลังถามกดนะ' };
    this.askerId = this.after(this.askerId);
    this.turn += 1;
    this.changed();
    return { ok: true };
  }

  /** "I'm ready to vote": the vote starts early once more than half say so. */
  toggleReady(id: string): Ack {
    if (this.phase !== 'talk') return { ok: false, error: 'ตอนนี้ไม่ใช่ช่วงถามตอบ' };
    if (!this.jobs.has(id)) return { ok: false, error: 'รอเล่นรอบหน้านะ' };
    if (!this.ready.delete(id)) this.ready.add(id);
    this.checkAllDone();
    this.changed();
    return { ok: true };
  }

  private startVote() {
    this.votes.clear();
    this.setPhase('vote', SPY_VOTE_MS, () => this.countVotes());
  }

  /** Accuse another player. Can be changed until everyone has voted. */
  vote(id: string, target: string): Ack {
    if (this.phase !== 'vote') return { ok: false, error: 'หมดเวลาโหวตแล้ว' };
    if (!this.jobs.has(id)) return { ok: false, error: 'รอเล่นรอบหน้านะ' };
    if (id === target) return { ok: false, error: 'โหวตตัวเองไม่ได้นะ!' };
    if (!this.jobs.has(target) || !this.players.has(target)) return { ok: false, error: 'ไม่มีผู้เล่นคนนี้ในรอบนี้' };
    this.votes.set(id, target);
    this.checkAllDone();
    this.changed();
    return { ok: true };
  }

  /** The spy stops the clock and names the place: one try, and it ends the round. */
  guess(id: string, name: string): Ack {
    if (this.phase !== 'talk') return { ok: false, error: 'ทายสถานที่ได้ก่อนเริ่มโหวตเท่านั้น' };
    if (id !== this.spyId) return { ok: false, error: 'เฉพาะสายลับเท่านั้นที่ทายสถานที่ได้' };
    if (!PLACES.some((p) => p.name === name)) return { ok: false, error: 'ไม่มีสถานที่นี้' };
    this.finish(name === this.place!.name ? 'guessed' : 'missed', { guess: name });
    return { ok: true };
  }

  private countVotes() {
    const count = new Map<string, number>();
    for (const t of this.votes.values()) count.set(t, (count.get(t) ?? 0) + 1);
    const most = Math.max(0, ...count.values());
    const top = [...count].filter(([, n]) => n === most).map(([t]) => t);
    const accused = top.length === 1 ? top[0] : undefined;
    this.finish(accused === this.spyId ? 'caught' : 'escaped', { accused });
  }

  private finish(end: SpyEnd, extra: Partial<SpyResult> = {}) {
    const gained: Record<string, number> = {};
    const others = [...this.jobs.keys()].filter((id) => id !== this.spyId && this.players.has(id));
    if (end === 'escaped') gained[this.spyId] = POINTS_ESCAPED;
    if (end === 'guessed') gained[this.spyId] = POINTS_GUESSED;
    if (end === 'missed') for (const id of others) gained[id] = POINTS_CAUGHT;
    if (end === 'caught') for (const id of others) gained[id] = POINTS_CAUGHT * (this.votes.get(id) === this.spyId ? 2 : 1);
    for (const [id, pts] of Object.entries(gained)) this.players.get(id)!.score += pts;
    this.gained = gained;
    this.result = {
      end,
      spyId: this.spyId,
      spyName: this.spyName,
      place: this.place!.name,
      votes: Object.fromEntries(this.votes),
      ...extra,
    };
    this.setPhase('result');
  }

  // ---------- players coming and going ----------

  protected forget(id: string) {
    if (!this.jobs.delete(id)) return;
    this.ready.delete(id);
    this.votes.delete(id);
    for (const [voter, target] of this.votes) if (target === id) this.votes.delete(voter);
    if (this.starterId === id) this.starterId = undefined;
    if (this.askerId === id) {
      this.askerId = this.after(id);
      this.turn += 1;
    }
    this.order = this.order.filter((o) => o !== id);
    // without a spy, or with only one person left to suspect, the round can't go on
    if ((this.phase === 'talk' || this.phase === 'vote') && (id === this.spyId || this.jobs.size < SPY_MIN_PLAYERS)) this.finish('gone');
  }

  private everyoneVoted() {
    const here = this.present();
    return here.length > 0 && here.every((id) => this.votes.has(id));
  }

  private enoughReady() {
    const here = this.present();
    return here.length > 0 && here.filter((id) => this.ready.has(id)).length >= this.readyNeeded;
  }

  protected checkAllDone() {
    const { round } = this;
    // defer so the last tap shows up first, then check again: it may have been taken back
    if (this.phase === 'talk' && this.enoughReady()) {
      setTimeout(() => this.phase === 'talk' && this.round === round && this.enoughReady() && this.startVote(), 600);
    } else if (this.phase === 'vote' && this.everyoneVoted()) {
      setTimeout(() => this.phase === 'vote' && this.round === round && this.everyoneVoted() && this.countVotes(), 600);
    }
  }

  // ---------- views ----------

  private secretOf(id: string): SpySecret | undefined {
    const job = this.jobs.get(id);
    if (job === undefined || !this.place) return undefined;
    return id === this.spyId ? { spy: true } : { spy: false, place: this.place.name, job };
  }

  viewFor(you: string): SpyState {
    const inRound = this.phase !== 'lobby' && this.phase !== 'final';
    const state: SpyState = {
      game: this.game,
      code: this.code,
      phase: this.phase,
      you,
      hostId: this.hostId,
      players: this.publicPlayers((id) => ({ submitted: this.ready.has(id), voted: this.votes.has(id) })),
      settings: this.settings,
      round: this.round,
      totalRounds: this.settings.rounds,
      places: PLACES.map(({ name, emoji }) => ({ name, emoji })),
      playing: inRound ? [...this.players.keys()].filter((id) => this.jobs.has(id)) : [],
      order: inRound ? this.order : [],
      turn: this.turn,
      ready: [...this.ready],
      readyNeeded: this.readyNeeded,
    };
    if (this.deadline) state.timeLeft = Math.max(0, this.deadline - Date.now());
    if (inRound) {
      state.secret = this.secretOf(you);
      state.starterId = this.starterId;
      state.askerId = this.askerId;
      state.myVote = this.votes.get(you);
    }
    if (this.phase === 'result') {
      state.result = this.result;
      state.gained = this.gained;
    }
    return state;
  }
}
