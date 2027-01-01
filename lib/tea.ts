import { BaseRoom, shuffle } from './room';
import type { Ack, TeaPhase, TeaSettings, TeaState, TeaWord } from './types';
import { TEA_WORDS } from './teawords';

/** what the host can choose from for a turn */
export const TEA_SECONDS = [30, 45, 60, 90, 120, 180];
export const TEA_MIN_PLAYERS = 2;
/** how long the guesser has to pick the best clue-giver */
export const PICK_MS = 30_000;
export const POINTS_WORD = 500;
export const POINTS_BEST = 500;

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(n)));

/**
 * ชาเย็น. One player guesses while everyone else sees the word and gives clues out loud, word after
 * word until the time is up. The guesser's phone is never told a word before the turn is over.
 */
export class TeaRoom extends BaseRoom {
  readonly game = 'tea';
  phase: TeaPhase = 'lobby';
  settings: TeaSettings = { level: 'general', turns: 1, seconds: 60 };
  /** turns played so far, counting the current one */
  round = 0;
  private unused: string[] = [];
  /** who guesses in what order, and how many turns each has had */
  private order: string[] = [];
  private had = new Map<string, number>();
  private guesserId = '';
  private guesserName = '';
  private word = '';
  /** goes up with every word, so two people tapping at once count once */
  private wordNo = 0;
  private words: TeaWord[] = [];
  private bestId?: string;
  private gained: Record<string, number> = {};
  private deadline?: number;

  // ---------- host controls ----------

  updateSettings(by: string, s: Partial<TeaSettings>): Ack {
    if (by !== this.hostId) return { ok: false, error: 'เฉพาะหัวห้องเท่านั้นที่ปรับตั้งค่าได้' };
    if (this.phase !== 'lobby') return { ok: false, error: 'เกมเริ่มไปแล้ว' };
    if (typeof s.level === 'string' && Object.hasOwn(TEA_WORDS, s.level) && s.level !== this.settings.level) {
      this.settings.level = s.level;
      this.unused = [];
    }
    if (Number.isFinite(s.turns)) this.settings.turns = clamp(s.turns!, 1, 5);
    if (TEA_SECONDS.includes(s.seconds!)) this.settings.seconds = s.seconds!;
    this.changed();
    return { ok: true };
  }

  start(by: string): Ack {
    if (by !== this.hostId) return { ok: false, error: 'เฉพาะหัวห้องเท่านั้นที่เริ่มเกมได้' };
    if (this.phase !== 'lobby') return { ok: false, error: 'เกมเริ่มไปแล้ว' };
    if (this.activePlayers().length < TEA_MIN_PLAYERS) return { ok: false, error: `ชาเย็นต้องมีผู้เล่นอย่างน้อย ${TEA_MIN_PLAYERS} คน` };
    for (const p of this.players.values()) p.score = 0;
    this.round = 0;
    this.had.clear();
    this.order = shuffle(this.activePlayers().map((p) => p.id));
    this.nextTurn();
    return { ok: true };
  }

  /** Host taps "next": also skips a guesser who isn't there, and ends a turn early. */
  advance(by: string): Ack {
    if (by !== this.hostId) return { ok: false, error: 'เฉพาะหัวห้องเท่านั้นที่ทำได้' };
    switch (this.phase) {
      case 'ready':
      case 'result':
        this.nextTurn();
        break;
      case 'guess':
        this.finish();
        break;
      case 'pick':
        this.setPhase('result');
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

  // ---------- turns ----------

  private setPhase(phase: TeaPhase, ms?: number, then?: () => void) {
    clearTimeout(this.timer);
    this.phase = phase;
    this.deadline = ms ? Date.now() + ms : undefined;
    if (ms && then) this.timer = setTimeout(then, ms);
    this.changed();
  }

  /** Everyone here who still has turns left: fewest turns first, then in order. */
  private queue(turnsHad = this.had): string[] {
    for (const id of this.players.keys()) if (!this.order.includes(id)) this.order.push(id);
    const had = (id: string) => turnsHad.get(id) ?? 0;
    const here = new Set(this.activePlayers().map((p) => p.id));
    return this.order.filter((id) => here.has(id) && had(id) < this.settings.turns).sort((a, b) => had(a) - had(b));
  }

  private turnsLeft() {
    return this.queue().reduce((n, id) => n + this.settings.turns - (this.had.get(id) ?? 0), 0);
  }

  /** The turns still to come: a full loop of the players (at least 4 turns), or fewer near the end. */
  private upNext() {
    const here = this.activePlayers().length;
    if (here < TEA_MIN_PLAYERS) return [];
    const had = new Map(this.had);
    return Array.from({ length: Math.min(this.turnsLeft(), Math.max(here, 4)) }, () => {
      const id = this.queue(had)[0];
      had.set(id, (had.get(id) ?? 0) + 1);
      return id;
    });
  }

  private nextTurn() {
    const next = this.queue()[0];
    this.words = [];
    this.gained = {};
    this.bestId = undefined;
    if (!next || this.activePlayers().length < TEA_MIN_PLAYERS) return this.setPhase('final');
    this.round += 1;
    this.had.set(next, (this.had.get(next) ?? 0) + 1);
    this.guesserId = next;
    this.guesserName = this.players.get(next)!.name;
    this.setPhase('ready');
  }

  private newWord() {
    if (this.unused.length === 0) this.unused = shuffle([...TEA_WORDS[this.settings.level].keys()]);
    this.word = this.unused.pop()!;
    this.wordNo += 1;
  }

  /** The guesser says they are ready: the first word goes up and the clock starts. */
  go(id: string): Ack {
    if (this.phase !== 'ready') return { ok: false, error: 'เริ่มไปแล้ว' };
    if (id !== this.guesserId) return { ok: false, error: 'รอให้คนทายกดเริ่ม' };
    this.newWord();
    this.setPhase('guess', this.settings.seconds * 1000, () => this.finish());
    return { ok: true };
  }

  /** Someone giving clues says the guesser got it, or gives up on the word. */
  solve(id: string, wordNo: number, got: boolean): Ack {
    if (this.phase !== 'guess') return { ok: false, error: 'หมดเวลาแล้ว' };
    if (id === this.guesserId) return { ok: false, error: 'คนทายกดเองไม่ได้นะ' };
    if (wordNo !== this.wordNo) return { ok: true }; // a friend tapped first
    this.words.push({ word: this.word, got });
    if (got) this.award(this.guesserId, POINTS_WORD);
    this.newWord();
    this.changed();
    return { ok: true };
  }

  private award(id: string, pts: number) {
    const p = this.players.get(id);
    if (!p) return;
    p.score += pts;
    this.gained[id] = (this.gained[id] ?? 0) + pts;
  }

  private helpers() {
    return [...this.players.keys()].filter((id) => id !== this.guesserId);
  }

  private finish() {
    this.words.push({ word: this.word, got: false });
    // thanking someone only means something when there were clues that worked and a choice of who to thank
    if (this.words.some((w) => w.got) && this.helpers().length > 1 && this.players.get(this.guesserId)?.connected) {
      this.setPhase('pick', PICK_MS, () => this.setPhase('result'));
    } else this.setPhase('result');
  }

  /** The guesser picks whose clues were the best. */
  vote(id: string, choice: string): Ack {
    if (this.phase !== 'pick') return { ok: false, error: 'เลือกไม่ได้แล้ว' };
    if (id !== this.guesserId) return { ok: false, error: 'ให้คนทายเป็นคนเลือก' };
    if (!this.helpers().includes(choice)) return { ok: false, error: 'เลือกคนนี้ไม่ได้' };
    this.bestId = choice;
    this.award(choice, POINTS_BEST);
    this.setPhase('result');
    return { ok: true };
  }

  // ---------- players coming and going ----------

  protected forget(id: string) {
    this.order = this.order.filter((x) => x !== id);
    this.had.delete(id);
    if (this.phase !== 'ready' && this.phase !== 'guess' && this.phase !== 'pick') return;
    if (id === this.guesserId) {
      if (this.phase === 'ready') this.nextTurn();
      else if (this.phase === 'guess') this.finish();
      else this.setPhase('result');
    } else if (this.helpers().length === 0) {
      if (this.phase === 'guess') this.finish();
      else this.setPhase('final');
    }
  }

  protected checkAllDone() {
    // a phone that goes to sleep comes back; the clock, or the host, moves things on
  }

  // ---------- views ----------

  viewFor(you: string): TeaState {
    const { phase } = this;
    const inTurn = phase !== 'lobby' && phase !== 'final';
    const over = phase === 'pick' || phase === 'result';
    const lastGot = this.words.findLast((w) => w.got)?.word;
    const state: TeaState = {
      game: this.game,
      code: this.code,
      phase,
      you,
      hostId: this.hostId,
      players: this.publicPlayers(() => ({ submitted: false, voted: false })),
      settings: this.settings,
      round: this.round,
      totalRounds: this.round + this.turnsLeft(),
      got: this.words.filter((w) => w.got).length,
      words: over ? this.words : [],
    };
    if (this.deadline) state.timeLeft = Math.max(0, this.deadline - Date.now());
    if (inTurn) {
      state.guesserId = this.guesserId;
      state.guesserName = this.guesserName;
      state.upNext = this.upNext();
    }
    if (phase === 'guess') {
      state.lastGot = lastGot;
      state.skipped = this.words.length - state.got;
      // the word is only for the others
      if (you !== this.guesserId) {
        state.word = this.word;
        state.wordNo = this.wordNo;
        state.hint = TEA_WORDS[this.settings.level].get(this.word);
      }
    }
    if (phase === 'result') {
      state.nextId = state.upNext?.[0];
      state.bestId = this.bestId;
      state.gained = this.gained;
    }
    return state;
  }
}
