import { randomUUID } from 'node:crypto';
import { cleanInput } from './text';
import { FACES } from './faces';
import type { Ack, GameId, PublicPlayer, RoomState } from './types';

export const MAX_PLAYERS = 12;

const COLORS = ['#ff6b6b', '#ffd93d', '#6bcB77', '#4d96ff', '#c77dff', '#ff9f1c', '#2ec4b6', '#f15bb5', '#9bdeac', '#ffafcc', '#a0c4ff', '#e9c46a'];

export interface Player {
  id: string;
  name: string;
  score: number;
  connected: boolean;
  color: string;
  /** profile photo (a small JPEG); a new id for every upload, so browsers can cache it */
  photo?: { id: string; data: Buffer };
  /** an emoji from FACES, used instead of a photo */
  face?: string;
}

const PHOTO_PREFIX = 'data:image/jpeg;base64,';
const PHOTO_MAX = 80_000;

/** The browser sends a small square JPEG as a data URL; anything else is refused. */
function parsePhoto(raw: unknown): Buffer | undefined {
  if (typeof raw !== 'string' || raw.length > PHOTO_MAX || !raw.startsWith(PHOTO_PREFIX)) return undefined;
  const data = Buffer.from(raw.slice(PHOTO_PREFIX.length), 'base64');
  return data.length > 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff ? data : undefined;
}

export function shuffle<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** What every game's room shares: the players, their pictures, and who the room's host is. */
export abstract class BaseRoom {
  abstract readonly game: GameId;
  hostId = '';
  players = new Map<string, Player>();
  lastActive = Date.now();
  protected timer?: ReturnType<typeof setTimeout>;

  constructor(public code: string, private onChange: (room: BaseRoom) => void) {}

  abstract viewFor(you: string): RoomState;
  abstract updateSettings(by: string, s: object): Ack;
  abstract start(by: string): Ack;
  abstract advance(by: string): Ack;
  abstract vote(id: string, choice: string): Ack;
  /** Someone left or lost their connection: move on if nobody else is being waited for. */
  protected abstract checkAllDone(): void;
  /** Drop what the current round holds about a player who left for good. */
  protected abstract forget(id: string): void;

  protected changed() {
    this.lastActive = Date.now();
    this.onChange(this);
  }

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

  /** Set the profile picture: a photo, or an emoji from FACES. An empty string removes it. */
  setPhoto(id: string, raw: unknown): Ack {
    const p = this.players.get(id);
    if (!p) return { ok: false, error: 'คุณไม่ได้อยู่ในเกมนี้' };
    if (raw === '') {
      if (!p.photo && !p.face) return { ok: true };
      p.photo = p.face = undefined;
    } else if (typeof raw === 'string' && FACES.includes(raw)) {
      if (p.face === raw) return { ok: true };
      p.photo = undefined;
      p.face = raw;
    } else {
      const data = parsePhoto(raw);
      if (!data) return { ok: false, error: 'ใช้รูปนี้ไม่ได้ ลองรูปอื่นนะ' };
      if (p.photo?.data.equals(data)) return { ok: true };
      p.photo = { id: randomUUID(), data };
      p.face = undefined;
    }
    this.changed();
    return { ok: true };
  }

  photoData(photoId: string): Buffer | undefined {
    return [...this.players.values()].find((p) => p.photo?.id === photoId)?.photo?.data;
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
    if (this.hostId === id) {
      const next = [...this.players.values()].find((q) => q.connected) ?? [...this.players.values()][0];
      this.hostId = next?.id ?? '';
    }
    this.forget(id);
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

  protected activePlayers() {
    return [...this.players.values()].filter((p) => p.connected);
  }

  dispose() {
    clearTimeout(this.timer);
  }

  protected publicPlayers(done: (id: string) => { submitted: boolean; voted: boolean }): PublicPlayer[] {
    return [...this.players.values()].map((p) => ({
      id: p.id,
      name: p.name,
      score: p.score,
      connected: p.connected,
      color: p.color,
      photo: p.photo && `/photo/${this.code}/${p.photo.id}.jpg`,
      face: p.face,
      ...done(p.id),
    }));
  }
}
