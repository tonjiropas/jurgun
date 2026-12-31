/**
 * Players leaving must not cost anyone else a turn, and "up next" must always come true.
 * Usage: npm run simulate:turns   (server at http://localhost:3000)
 */
import type { ClientState } from '../lib/types';
import { assert, Bot, run } from './bots';

run(async () => {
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
