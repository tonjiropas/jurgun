import { DECKS, findDeckName, type Question } from './decks';
import { cleanInput, normalize } from './text';
import type { Ack, ClientState, Phase, PublicPlayer, RevealOption, Settings } from './types';

export const ANSWER_MS = 90_000;
export const VOTE_MS = 45_000;
export const POINTS_TRUTH = 1000;
export const POINTS_FOOL = 500;
export const MAX_PLAYERS = 12;
export const MIN_PLAYERS = 2;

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
  settings: Settings = { decks: DECKS.map((d) => d.id), rounds: 7 };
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
    if (!name) return { ok: false, error: 'Pick a name first.' };
    if (this.players.size >= MAX_PLAYERS) return { ok: false, error: 'This room is full.' };
    if ([...this.players.values()].some((p) => p.name.toLowerCase() === name.toLowerCase())) {
      return { ok: false, error: 'Someone in this room already has that name.' };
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
    if (this.hostId === id) {
      const next = [...this.players.values()].find((q) => q.connected) ?? [...this.players.values()][0];
      this.hostId = next?.id ?? '';
    }
    this.checkAllDone();
    this.changed();
  }

  kick(by: string, target: string): Ack {
    if (by !== this.hostId) return { ok: false, error: 'Only the host can do that.' };
    if (by === target) return { ok: false, error: "You can't kick yourself." };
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
    if (by !== this.hostId) return { ok: false, error: 'Only the host can change settings.' };
    if (this.phase !== 'lobby') return { ok: false, error: 'The game has already started.' };
    if (Array.isArray(s.decks)) {
      const valid = s.decks.filter((d) => DECKS.some((x) => x.id === d));
      if (valid.length === 0) return { ok: false, error: 'Pick at least one deck.' };
      this.settings.decks = valid;
    }
    if (typeof s.rounds === 'number') this.settings.rounds = Math.max(1, Math.min(20, Math.round(s.rounds)));
    this.changed();
    return { ok: true };
  }

  start(by: string): Ack {
    if (by !== this.hostId) return { ok: false, error: 'Only the host can start the game.' };
    if (this.phase !== 'lobby') return { ok: false, error: 'The game has already started.' };
    if (this.activePlayers().length < MIN_PLAYERS) return { ok: false, error: `You need at least ${MIN_PLAYERS} players (3+ is more fun).` };
    for (const p of this.players.values()) p.score = 0;
    this.round = 0;
    this.nextRound();
    return { ok: true };
  }

  /** Host taps "next": reveal -> scores -> next question (or final). Also skips timers. */
  advance(by: string): Ack {
    if (by !== this.hostId) return { ok: false, error: 'Only the host can do that.' };
    switch (this.phase) {
      case 'answer':
        this.startVote();
        break;
      case 'vote':
        this.startReveal();
        break;
      case 'reveal':
        this.setPhase(this.round >= this.settings.rounds ? 'final' : 'scores');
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
        return { ok: false, error: 'Nothing to advance.' };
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
        if (this.phase === 'answer') this.startVote();
        else if (this.phase === 'vote') this.startReveal();
      }, ms);
    }
    this.changed();
  }

  private pickQuestion(): Question {
    const pool = DECKS.filter((d) => this.settings.decks.includes(d.id)).flatMap((d) => d.questions);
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
    this.answers.clear();
    this.votes.clear();
    this.options = [];
    this.gained = {};
    this.setPhase('answer', ANSWER_MS);
  }

  submitAnswer(id: string, raw: string): Ack {
    if (this.phase !== 'answer' || !this.question) return { ok: false, error: 'Answers are closed.' };
    if (!this.players.has(id)) return { ok: false, error: "You're not in this room." };
    const text = cleanInput(raw, 60);
    if (!text) return { ok: false, error: 'Type something sneaky first.' };
    const n = normalize(text);
    const truths = [this.question.answer, ...(this.question.alts ?? [])].map(normalize);
    if (truths.includes(n)) {
      return { ok: false, error: "That's actually the real answer! Make up a fake one." };
    }
    this.answers.set(id, text);
    this.checkAllDone();
    this.changed();
    return { ok: true };
  }

  private startVote() {
    if (!this.question) return;
    const byText = new Map<string, Option>();
    for (const [pid, text] of this.answers) {
      const key = normalize(text);
      const opt = byText.get(key);
      if (opt) opt.authors.push(pid);
      else byText.set(key, { id: '', text, isTruth: false, authors: [pid] });
    }
    const all = shuffle([...byText.values(), { id: '', text: this.question.answer, isTruth: true, authors: [] }]);
    all.forEach((o, i) => (o.id = `o${i}`));
    this.options = all;
    this.setPhase('vote', VOTE_MS);
  }

  vote(id: string, optionId: string): Ack {
    if (this.phase !== 'vote') return { ok: false, error: 'Voting is closed.' };
    if (!this.players.has(id)) return { ok: false, error: "You're not in this room." };
    const opt = this.options.find((o) => o.id === optionId);
    if (!opt) return { ok: false, error: "That answer doesn't exist." };
    if (opt.authors.includes(id)) return { ok: false, error: "You can't vote for your own answer!" };
    this.votes.set(id, optionId);
    this.checkAllDone();
    this.changed();
    return { ok: true };
  }

  private startReveal() {
    const gained: Record<string, number> = {};
    const add = (pid: string, pts: number) => {
      if (!this.players.has(pid)) return;
      gained[pid] = (gained[pid] ?? 0) + pts;
    };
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
    if (this.phase === 'answer' && active.every((p) => this.answers.has(p.id))) {
      // defer so the triggering submit's ack/state goes out first
      setTimeout(() => this.phase === 'answer' && this.startVote(), 600);
    } else if (this.phase === 'vote' && active.every((p) => this.votes.has(p.id))) {
      setTimeout(() => this.phase === 'vote' && this.startReveal(), 600);
    }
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
      submitted: this.answers.has(p.id),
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
      totalRounds: this.settings.rounds,
    };
    if (this.deadline) state.timeLeft = Math.max(0, this.deadline - Date.now());
    if (this.phase !== 'lobby' && this.question) {
      state.prompt = this.question.prompt;
      state.deckName = findDeckName(this.question.id);
      state.myAnswer = this.answers.get(you);
    }
    if (this.phase === 'vote') {
      state.options = this.options.map((o) => ({ id: o.id, text: o.text, mine: o.authors.includes(you) }));
      state.myVote = this.votes.get(you);
    }
    if (this.phase === 'reveal' || this.phase === 'scores' || this.phase === 'final') {
      const voters = (oid: string) => [...this.votes].filter(([, v]) => v === oid).map(([pid]) => pid);
      const reveal: RevealOption[] = this.options.map((o) => ({
        id: o.id,
        text: o.text,
        isTruth: o.isTruth,
        authors: o.authors,
        voters: voters(o.id),
      }));
      // fakes first (most votes last for drama), truth at the very end
      reveal.sort((a, b) => Number(a.isTruth) - Number(b.isTruth) || a.voters.length - b.voters.length);
      state.reveal = reveal;
      state.gained = this.gained;
      state.myVote = this.votes.get(you);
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
    const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    let code = '';
    do {
      code = Array.from({ length: 4 }, () => letters[Math.floor(Math.random() * letters.length)]).join('');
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
