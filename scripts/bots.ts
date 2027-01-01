/** Helpers for the game simulations: bots that connect to a running server. */
import { io, type Socket } from 'socket.io-client';
import type { Ack, RoomState } from '../lib/types';

export const URL = process.env.URL ?? 'http://localhost:3000';

export class Bot<S extends RoomState> {
  id = `bot-${Math.random().toString(36).slice(2, 14)}`;
  socket: Socket;
  state!: S;
  constructor(public name: string) {
    this.socket = io(URL, { transports: ['websocket'], forceNew: true });
    this.socket.on('state', (s: S) => (this.state = s));
  }
  emit(ev: string, payload: object = {}) {
    return new Promise<Ack>((res) => this.socket.emit(ev, payload, res));
  }
  create(game: string) {
    return this.emit('create', { name: this.name, playerId: this.id, game });
  }
  join(code: string) {
    return this.emit('join', { code, name: this.name, playerId: this.id });
  }
  until(pred: (s: S) => boolean, ms = 20_000) {
    return new Promise<S>((res, rej) => {
      if (this.state && pred(this.state)) return res(this.state);
      const t = setTimeout(() => rej(new Error(`${this.name} timed out in ${this.state?.phase}`)), ms);
      const on = (s: S) => {
        if (!pred(s)) return;
        clearTimeout(t);
        this.socket.off('state', on);
        res(s);
      };
      this.socket.on('state', on);
    });
  }
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function assert(cond: unknown, msg: string) {
  if (!cond) throw new Error('FAIL: ' + msg);
  console.log('  ok  ' + msg);
}

export const same = (a: object | undefined, b: object) => !!a && JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

export function run(main: () => Promise<void>) {
  main().then(
    () => { console.log('All checks passed.'); process.exit(0); },
    (e) => { console.error(e); process.exit(1); },
  );
}
