import { HINTS } from './hints';
import { BaseRoom, shuffle } from './room';
import type { Ack, WordCatch, WordPhase, WordSettings, WordState } from './types';
import { TOPICS, WORDS } from './words';

export const WORD_MIN_PLAYERS = 3;
/** how long a catch waits for someone to back it up */
export const CLAIM_MS = 15_000;
export const POINTS_CATCH = 500;
/** never said a word of theirs all round */
export const POINTS_SAFE = 1000;

/** Shown when the word's own hint would make the reader say *their* word. */
const PLAIN_HINT = 'เล่าเรื่องของตัวเองที่เกี่ยวกับคำนี้ก่อน แล้วถามเขากลับ';

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(n)));

/**
 * คำต้องห้าม. Everyone has a word that all the others can see but they can't. The room just talks;
 * say your own word and you are caught, get a new one, and carry on until the time is up.
 */
export class WordRoom extends BaseRoom {
  readonly game = 'word';
  phase: WordPhase = 'lobby';
  settings: WordSettings = { level: 'easy', rounds: 3, minutes: 4 };
  round = 0;
  private unused: string[] = [];
  private words = new Map<string, string>();
  private topics: string[] = [];
  private claims = new Map<string, { id: number; by: string }>();
  private lastClaim = 0;
  private catches: WordCatch[] = [];
  private gained: Record<string, number> = {};
  private safe: string[] = [];
  private deadline?: number;

  // ---------- host controls ----------

  updateSettings(by: string, s: Partial<WordSettings>): Ack {
    if (by !== this.hostId) return { ok: false, error: 'เฉพาะหัวห้องเท่านั้นที่ปรับตั้งค่าได้' };
    if (this.phase !== 'lobby') return { ok: false, error: 'เกมเริ่มไปแล้ว' };
    if (typeof s.level === 'string' && Object.hasOwn(WORDS, s.level) && s.level !== this.settings.level) {
      this.settings.level = s.level;
      this.unused = [];
      this.topics = [];
    }
    if (Number.isFinite(s.rounds)) this.settings.rounds = clamp(s.rounds!, 1, 10);
    if (Number.isFinite(s.minutes)) this.settings.minutes = clamp(s.minutes!, 2, 15);
    this.changed();
    return { ok: true };
  }

  start(by: string): Ack {
    if (by !== this.hostId) return { ok: false, error: 'เฉพาะหัวห้องเท่านั้นที่เริ่มเกมได้' };
    if (this.phase !== 'lobby') return { ok: false, error: 'เกมเริ่มไปแล้ว' };
    if (!this.enough) return { ok: false, error: `คำต้องห้ามต้องมีผู้เล่นอย่างน้อย ${WORD_MIN_PLAYERS} คน` };
    for (const p of this.players.values()) p.score = 0;
    this.round = 0;
    this.nextRound();
    return { ok: true };
  }

  /** Host taps "next": also ends the round early. */
  advance(by: string): Ack {
    if (by !== this.hostId) return { ok: false, error: 'เฉพาะหัวห้องเท่านั้นที่ทำได้' };
    switch (this.phase) {
      case 'talk':
        this.finish();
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
    return this.activePlayers().length >= WORD_MIN_PLAYERS;
  }

  // ---------- rounds ----------

  private setPhase(phase: WordPhase, ms?: number, then?: () => void) {
    clearTimeout(this.timer);
    this.phase = phase;
    this.deadline = ms ? Date.now() + ms : undefined;
    if (ms && then) this.timer = setTimeout(then, ms);
    this.changed();
  }

  private newWord(): string {
    if (this.unused.length === 0) {
      const taken = new Set(this.words.values());
      this.unused = shuffle(WORDS[this.settings.level].filter((w) => !taken.has(w)));
    }
    return this.unused.pop()!;
  }

  private nextTopic() {
    this.topics.pop();
    if (this.topics.length === 0) this.topics = shuffle(TOPICS[this.settings.level]);
  }

  private nextRound() {
    this.round += 1;
    this.words.clear();
    for (const p of this.activePlayers()) this.words.set(p.id, this.newWord());
    this.nextTopic();
    this.claims.clear();
    this.catches = [];
    this.gained = {};
    this.safe = [];
    this.setPhase('talk', this.settings.minutes * 60_000, () => this.finish());
  }

  /** Anyone can ask for something else to talk about. */
  newTopic(id: string): Ack {
    if (this.phase !== 'talk') return { ok: false, error: 'ตอนนี้ไม่ใช่ช่วงคุย' };
    if (!this.words.has(id)) return { ok: false, error: 'รอเล่นรอบหน้านะ' };
    this.nextTopic();
    this.changed();
    return { ok: true };
  }

  /** "They said it!" Another player has to agree before it counts. */
  claim(by: string, target: string): Ack {
    if (this.phase !== 'talk') return { ok: false, error: 'หมดเวลาแล้ว' };
    if (!this.words.has(by)) return { ok: false, error: 'รอเล่นรอบหน้านะ' };
    if (by === target) return { ok: false, error: 'จับตัวเองไม่ได้นะ' };
    if (!this.words.has(target)) return { ok: false, error: 'ไม่มีผู้เล่นคนนี้ในรอบนี้' };
    if (this.claims.has(target)) return { ok: false, error: 'มีคนกดจับไปแล้ว ช่วยยืนยันหน่อย' };
    const id = ++this.lastClaim;
    this.claims.set(target, { id, by });
    if (this.witnesses(target, by).length === 0) this.caught(target); // nobody else is here to ask
    else {
      setTimeout(() => {
        if (this.claims.get(target)?.id !== id) return;
        this.claims.delete(target);
        this.changed();
      }, CLAIM_MS).unref?.();
    }
    this.changed();
    return { ok: true };
  }

  /** Players who can back up a catch: in the round, here now, and not one of the two. */
  private witnesses(target: string, by: string) {
    return this.activePlayers().filter((p) => this.words.has(p.id) && p.id !== target && p.id !== by);
  }

  /** The first other player to answer settles it. */
  judge(id: string, target: string, claimId: number, yes: boolean): Ack {
    const claim = this.claims.get(target);
    // the claimed player gets the same answer as for no claim, so they can't fish for one
    if (this.phase !== 'talk' || !claim || claim.id !== claimId || id === target) return { ok: false, error: 'ตัดสินไปแล้ว' };
    if (!this.words.has(id)) return { ok: false, error: 'รอเล่นรอบหน้านะ' };
    if (id === claim.by) {
      // the one who tapped can only take it back
      if (yes) return { ok: false, error: 'ต้องให้เพื่อนอีกคนยืนยัน' };
      this.claims.delete(target);
    } else if (yes) this.caught(target);
    else this.claims.delete(target);
    this.changed();
    return { ok: true };
  }

  private caught(target: string) {
    const { id, by } = this.claims.get(target)!;
    this.claims.delete(target);
    this.catches.push({ id, targetId: target, targetName: this.players.get(target)!.name, byId: by, byName: this.players.get(by)?.name ?? '', word: this.words.get(target)! });
    this.words.set(target, this.newWord());
    this.award(by, POINTS_CATCH);
  }

  private award(id: string, pts: number) {
    const p = this.players.get(id);
    if (!p) return;
    p.score += pts;
    this.gained[id] = (this.gained[id] ?? 0) + pts;
  }

  private finish() {
    this.claims.clear();
    const caught = new Set(this.catches.map((c) => c.targetId));
    this.safe = [...this.words.keys()].filter((id) => !caught.has(id));
    for (const id of this.safe) this.award(id, POINTS_SAFE);
    this.setPhase('result');
  }

  vote(): Ack {
    return { ok: false, error: 'เกมนี้ทำแบบนั้นไม่ได้' };
  }

  // ---------- players coming and going ----------

  protected forget(id: string) {
    if (!this.words.delete(id) || this.phase !== 'talk') return;
    this.claims.delete(id);
    for (const [target, c] of this.claims) if (c.by === id) this.claims.delete(target);
    if (this.words.size < WORD_MIN_PLAYERS) this.finish();
  }

  protected checkAllDone() {
    // a claim may be waiting for someone who just went away
    if (this.phase !== 'talk') return;
    for (const [target, c] of [...this.claims]) if (this.witnesses(target, c.by).length === 0) this.caught(target);
  }

  // ---------- views ----------

  viewFor(you: string): WordState {
    const { phase } = this;
    const state: WordState = {
      game: this.game,
      code: this.code,
      phase,
      you,
      hostId: this.hostId,
      players: this.publicPlayers(() => ({ submitted: false, voted: false })),
      settings: this.settings,
      round: this.round,
      totalRounds: this.settings.rounds,
      playing: phase === 'talk' || phase === 'result' ? [...this.players.keys()].filter((id) => this.words.has(id)) : [],
      words: {},
      claims: [],
      catches: phase === 'talk' || phase === 'result' ? this.catches : [],
    };
    if (this.deadline) state.timeLeft = Math.max(0, this.deadline - Date.now());
    if (phase === 'talk') {
      state.topic = this.topics[this.topics.length - 1];
      // never your own word, nor that someone is trying to catch you
      state.words = Object.fromEntries([...this.words].filter(([id]) => id !== you));
      const own = this.words.get(you);
      state.hints = Object.fromEntries(Object.entries(state.words).map(([id, word]) => {
        const hint = HINTS.get(word);
        return [id, hint && !(own && hint.includes(own)) ? hint : PLAIN_HINT];
      }));
      state.claims = [...this.claims].filter(([target]) => target !== you).map(([targetId, c]) => ({ id: c.id, targetId, byId: c.by }));
    }
    if (phase === 'result') {
      state.words = Object.fromEntries(this.words);
      state.gained = this.gained;
      state.safe = this.safe;
    }
    return state;
  }
}
