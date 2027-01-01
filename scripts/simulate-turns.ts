/**
 * Players leaving must not cost anyone else a turn, and "up next" must always come true.
 * Usage: npm run simulate:turns   (server at http://localhost:3000)
 */
import { DreamRoom } from '../lib/dream';
import { TeaRoom } from '../lib/tea';
import type { ClientState } from '../lib/types';
import { assert, Bot, run } from './bots';

/** ใบ้ฝัน and ชาเย็น, in this process: random games where people come and go. */
function predictions() {
  for (const Room of [DreamRoom, TeaRoom]) {
    let checked = 0;
    for (let game = 0; game < 60; game++) {
      const room = new Room('0000', () => {});
      const view = () => {
        const s = room.viewFor(room.hostId);
        return { now: s.game === 'dream' ? s.tellerId : s.guesserId, next: s.upNext };
      };
      let n = 0;
      const add = () => room.join(`player-${n}`, `P${n++}`);
      for (let i = 0; i < 3 + (game % 8); i++) add();
      room.updateSettings(room.hostId, { turns: 1 + (game % 3) });
      room.start(room.hostId);
      // after this step nobody comes or goes, so the rest of the game must go exactly as shown
      const calm = game % 7;
      for (let step = 0; room.phase !== 'final'; step++) {
        if (step < calm) {
          const ids = [...room.players.keys()];
          const id = ids[Math.floor(Math.random() * ids.length)];
          const dice = Math.random();
          if (dice < 0.3) add();
          else if (dice < 0.55 && ids.length > 4) room.remove(id);
          else if (dice < 0.75) room.disconnect(id);
          else room.join(id, '');
        }
        const before = view().next!;
        if (!before) break;
        const { round } = room;
        while (room.round === round && (room.phase as string) !== 'final') room.advance(room.hostId);
        const after = view();
        const ended = (room.phase as string) === 'final';
        if (ended ? before.length > 0 || after.next : after.now !== before[0] || before.slice(1).some((id, i) => after.next![i] !== id)) {
          throw new Error(`FAIL: ${room.game} round ${round}: said ${before}, got ${after.now} then ${after.next}`);
        }
        checked++;
      }
      room.dispose();
    }
    assert(checked > 200, `${Room.name}: ${checked} turns went to exactly the players shown`);
  }
}

run(async () => {
  predictions();
  for (const mode of ['friends', 'tease']) {
    const bots = ['A', 'B', 'C', 'D', 'E'].map((n) => new Bot<ClientState>(n));
    const [a, b, , d, e] = bots;
    const { code } = await a.create('jurgun');
    for (const x of bots.slice(1)) await x.join(code!);
    await a.emit('settings', { mode, turns: 2 });
    await a.emit('start');
    const name = (id?: string) => bots.find((x) => x.id === id)?.name;
    const now = (s: ClientState) => name(s.subjectId ?? s.targetId);
    const turn = async (round: number) => {
      const s = await a.until((s) => s.phase === 'answer' && s.round === round);
      return { now: now(s), next: s.upNext!.map(name).join('') };
    };
    // nobody answers, so the room host can skip straight to the scores
    const skip = async (round: number) => {
      await a.emit('advance');
      await a.until((s) => s.phase === 'scores' && s.round === round);
      await a.emit('advance');
    };
    const is = (t: { now?: string; next: string }, n: string, next: string) =>
      assert(t.now === n && t.next === next, `${mode}: turn ${t.now}, then ${t.next}`);

    is(await turn(1), 'A', 'BCDEA');
    await skip(1);
    is(await turn(2), 'B', 'CDEAB');
    await skip(2);
    is(await turn(3), 'C', 'DEABC');
    await a.emit('kick', { playerId: b.id });
    await a.until((s) => s.players.length === 4);
    is(await turn(3), 'C', 'DEAC');
    await skip(3);
    is(await turn(4), 'D', 'EACD');
    await a.emit('kick', { playerId: d.id });
    await a.until((s) => s.players.length === 3);
    assert(a.state.upNext!.map(name).join('') === 'EA', `${mode}: D left on their own turn, E is still next`);
    await skip(4);
    is(await turn(5), 'E', 'A');
    await skip(5);
    is(await turn(6), 'A', '');
    assert(await e.until((s) => s.round === 6 && s.upNext!.length === 0), `${mode}: last turn on another phone too`);
    await a.emit('advance');
    const end = await a.until((s) => s.phase === 'final');
    assert(!end.upNext, `${mode}: no turns shown once the game is over`);
    bots.forEach((x) => x.socket.disconnect());
  }
  const a = new Bot<ClientState>('A'), b = new Bot<ClientState>('B');
  await b.join((await a.create('jurgun')).code!);
  await a.emit('settings', { mode: 'classic' });
  await a.emit('start');
  assert(!(await a.until((s) => s.phase === 'answer')).upNext, 'classic has no turns');
});
