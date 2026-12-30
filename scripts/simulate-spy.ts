/**
 * Plays สายลับอยู่ไหน with 5 bots and checks the rules, the scores, and that no phone is told a secret.
 * Usage: npm run simulate:spy   (server at http://localhost:3000)
 */
import { io, type Socket } from 'socket.io-client';
import { PLACES } from '../lib/places';
import type { Ack, SpyState } from '../lib/types';

const URL = process.env.URL ?? 'http://localhost:3000';
const NAMES = ['A', 'B', 'C', 'D', 'E'];

interface Bot { name: string; id: string; socket: Socket; state?: SpyState }
const emit = (b: Bot, ev: string, payload: unknown = {}) => new Promise<Ack>((res) => b.socket.emit(ev, payload, (a: Ack) => res(a)));
const waitFor = (b: Bot, pred: (s: SpyState) => boolean, ms = 10_000) =>
  new Promise<SpyState>((res, rej) => {
    if (b.state && pred(b.state)) return res(b.state);
    const t = setTimeout(() => rej(new Error(`${b.name} timed out`)), ms);
    const on = (s: SpyState) => { if (pred(s)) { clearTimeout(t); b.socket.off('state', on); res(s); } };
    b.socket.on('state', on);
  });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
function assert(cond: unknown, msg: string) {
  if (!cond) throw new Error('FAIL: ' + msg);
  console.log('  ok  ' + msg);
}
const same = (a: object, b: object) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

async function main() {
  assert(PLACES.length === 30 && new Set(PLACES.map((p) => p.name)).size === 30 && PLACES.every((p) => new Set(p.jobs).size === 6), '30 different places with 6 jobs each');
  const bots: Bot[] = NAMES.map((name, i) => {
    const socket = io(URL, { transports: ['websocket'], forceNew: true });
    const b: Bot = { name, id: `sbot-${i}-${Math.random().toString(36).slice(2, 10)}`, socket };
    socket.on('state', (s: SpyState) => (b.state = s));
    return b;
  });
  await Promise.all(bots.map((b) => new Promise((r) => b.socket.on('connect', () => r(null)))));
  const [host] = bots;
  const { code } = await emit(host, 'create', { name: 'A', playerId: host.id, game: 'spy' });
  await waitFor(host, (s) => s.game === 'spy');
  assert(host.state!.phase === 'lobby', 'created a spy room');
  await emit(bots[1], 'join', { code, name: 'B', playerId: bots[1].id });
  assert(!(await emit(host, 'start')).ok, 'two players are not enough');
  await emit(bots[2], 'join', { code, name: 'C', playerId: bots[2].id });
  await emit(bots[3], 'join', { code, name: 'D', playerId: bots[3].id });
  assert(!(await emit(bots[1], 'settings', { rounds: 3 })).ok, 'only the host changes settings');
  assert((await emit(host, 'settings', { rounds: 6, minutes: 99 })).ok && host.state!.settings.rounds === 6 && host.state!.settings.minutes === 12, 'settings are kept within limits');
  assert(!(await emit(host, 'answer', { text: 'x' })).ok && !(await emit(host, 'card', { card: 'cut' })).ok, "the other game's moves are refused");
  assert((await emit(host, 'start')).ok, 'game started');

  let four = bots.slice(0, 4);
  const score: Record<string, number> = Object.fromEntries(bots.map((b) => [b.id, 0]));
  const seen = new Set<string>();
  const starters: string[] = [];

  /** Wait for the round, then check what each phone was told. */
  const deal = async (round: number, players: Bot[]) => {
    for (const b of players) await waitFor(b, (s) => s.phase === 'talk' && s.round === round);
    const spies = players.filter((b) => b.state!.secret!.spy);
    const others = players.filter((b) => !b.state!.secret!.spy);
    const places = new Set(others.map((b) => (b.state!.secret as { place: string }).place));
    assert(spies.length === 1 && places.size === 1, `round ${round}: one spy, everyone else shares a place`);
    const place = [...places][0];
    assert(!seen.has(place), 'a new place');
    seen.add(place);
    assert(new Set(others.map((b) => (b.state!.secret as { job: string }).job)).size === others.length, 'different jobs');
    const spy = spies[0];
    for (const b of players) {
      const { secret, places: list, ...rest } = b.state!;
      const text = JSON.stringify(rest);
      if (/spy(Id|Name)|"result"|"secret"/.test(text) || text.includes(place) || list.length !== 30) throw new Error('FAIL: secret leaked to ' + b.name);
      if (b === spy && !same(secret!, { spy: true })) throw new Error('FAIL: the spy was told more');
    }
    const { order, askerId, turn } = host.state!;
    if (order.length !== players.length || !players.every((b) => order.includes(b.id) && same(b.state!.order, order) && b.state!.askerId === order[0]) || turn !== 1) throw new Error('FAIL: the asking circle');
    if (starters.length < 4 && starters.includes(askerId!)) throw new Error('FAIL: the same player asked first again');
    starters.push(askerId!);
    console.log('  ok  everyone sees the same asking circle, with a new first asker');
    console.log('  ok  no phone is told who the spy is, and the spy is not told the place');
    return { spy, others, place };
  };
  const toVote = async (round: number, players: Bot[]) => {
    await emit(host, 'advance');
    for (const b of players) await waitFor(b, (s) => s.phase === 'vote' && s.round === round);
  };
  const result = async (round: number, expected: Record<string, number>, end: string) => {
    const s = await waitFor(host, (s) => s.phase === 'result' && s.round === round);
    assert(s.result!.end === end && same(s.gained!, expected), `${end}: points are right`);
    for (const [id, n] of Object.entries(expected)) score[id] += n;
    assert(s.players.every((p) => p.score === score[p.id]), 'totals add up');
    return s.result!;
  };

  // round 1: ready to vote, then the spy is caught
  {
    const { spy, others } = await deal(1, four);
    { // once round the circle
      const { order } = host.state!;
      const by = (id: string) => bots.find((b) => b.id === id)!;
      const outsider = order.slice(2).map(by).find((b) => b !== host)!;
      assert(!(await emit(outsider, 'next', { turn: 1 })).ok, 'only the asker, the one after them, or the host moves it on');
      assert((await emit(by(order[0]), 'next', { turn: 1 })).ok && !(await emit(by(order[1]), 'next', { turn: 1 })).ok, 'two taps move it on once');
      for (let t = 2; t <= 4; t++) {
        await waitFor(host, (s) => s.turn === t);
        if (host.state!.askerId !== order[t - 1]) throw new Error('FAIL: the next in the circle asks');
        await emit(by(order[t - 1]), 'next', { turn: t });
      }
      await waitFor(host, (s) => s.turn === 5);
      assert(host.state!.askerId === order[0], 'the next in the circle asks, round and round');
    }
    assert(host.state!.readyNeeded === 3, '3 of 4 must be ready');
    assert(!(await emit(others[0], 'guess', { place: PLACES[0].name })).ok, 'only the spy can name the place');
    assert(!(await emit(others[0], 'vote', { optionId: spy.id })).ok, 'no voting during the questions');
    await emit(others[0], 'ready'); await emit(others[1], 'ready');
    await sleep(800);
    assert(host.state!.phase === 'talk', 'two ready players do not start the vote');
    await emit(others[1], 'ready'); await emit(others[1], 'ready'); await emit(others[2], 'ready');
    await waitFor(host, (s) => s.phase === 'vote');
    assert(true, 'three do');
    assert(!(await emit(spy, 'guess', { place: PLACES[0].name })).ok, 'too late for the spy to name the place');
    assert(!(await emit(others[0], 'vote', { optionId: others[0].id })).ok, 'cannot accuse yourself');
    await emit(others[0], 'vote', { optionId: spy.id });
    await emit(others[1], 'vote', { optionId: spy.id });
    await emit(others[2], 'vote', { optionId: others[0].id });
    if (JSON.stringify(bots[1].state!.players).includes(`"${spy.id}":`) || 'votes' in bots[1].state!) throw new Error('FAIL: votes leaked');
    await emit(spy, 'vote', { optionId: others[0].id });
    // 2 against 2 for now: one changes their mind before the count
    await emit(others[2], 'vote', { optionId: spy.id });
    await result(1, { [others[0].id]: 1000, [others[1].id]: 1000, [others[2].id]: 1000 }, 'caught');
  }
  // round 2: the vote is tied, someone joins halfway
  await emit(host, 'advance');
  {
    const { spy, others } = await deal(2, four);
    await emit(bots[4], 'join', { code, name: 'E', playerId: bots[4].id });
    await waitFor(bots[4], (s) => s.phase === 'talk');
    assert(!bots[4].state!.secret && !bots[4].state!.playing.includes(bots[4].id), 'someone who joins halfway gets no card');
    assert(!(await emit(bots[4], 'ready')).ok, 'and waits for the next round');
    await toVote(2, four);
    assert(!(await emit(others[0], 'vote', { optionId: bots[4].id })).ok && !(await emit(bots[4], 'vote', { optionId: spy.id })).ok, 'and is not part of the vote');
    await emit(others[0], 'vote', { optionId: spy.id }); await emit(others[1], 'vote', { optionId: spy.id });
    await emit(others[2], 'vote', { optionId: others[0].id }); await emit(spy, 'vote', { optionId: others[0].id });
    const r = await result(2, { [spy.id]: 1000 }, 'escaped');
    assert(!r.accused, 'a tie votes nobody out');
  }
  // round 3: the wrong person is voted out, with everyone playing
  await emit(host, 'advance');
  four = bots;
  {
    const { spy, others } = await deal(3, bots);
    await toVote(3, bots);
    for (const b of bots) await emit(b, 'vote', { optionId: b === others[0] ? others[1].id : others[0].id });
    const r = await result(3, { [spy.id]: 1000 }, 'escaped');
    assert(r.accused === others[0].id && r.spyId === spy.id, 'the result names who was voted out and the spy');
  }
  // rounds 4 and 5: the spy names the place, right and wrong
  await emit(host, 'advance');
  {
    const { spy, place } = await deal(4, bots);
    assert(!(await emit(spy, 'guess', { place: 'ดาวพลูโต' })).ok, 'it has to be on the list');
    await emit(spy, 'guess', { place });
    await result(4, { [spy.id]: 1500 }, 'guessed');
  }
  await emit(host, 'advance');
  {
    const { spy, others, place } = await deal(5, bots);
    await emit(spy, 'guess', { place: PLACES.find((p) => p.name !== place)!.name });
    await result(5, Object.fromEntries(others.map((b) => [b.id, 500])), 'missed');
  }
  // round 6: the spy leaves
  await emit(host, 'advance');
  {
    const { spy, others } = await deal(6, bots);
    await emit(spy, 'leave');
    const s = await waitFor(others[0], (s) => s.phase === 'result' && s.round === 6);
    assert(s.result!.end === 'gone' && Object.keys(s.gained!).length === 0 && s.result!.spyName === spy.name, 'the spy leaves: the round ends without points');
    const boss = others.find((b) => b.id === b.state!.hostId)!;
    await emit(boss, 'advance');
    await waitFor(boss, (s) => s.phase === 'final');
    assert(boss.state!.players.length === 4, 'final screen after the last round');
    // new game; a lost connection must not hold up the vote
    await emit(boss, 'advance');
    await emit(boss, 'start');
    await waitFor(boss, (s) => s.phase === 'talk' && s.round === 1);
    assert(boss.state!.players.every((p) => p.score === 0), 'a new game starts from zero');
    const rest = others.filter((b) => b !== boss);
    await emit(boss, 'advance');
    await waitFor(boss, (s) => s.phase === 'vote');
    for (const b of [boss, rest[0], rest[1]]) await emit(b, 'vote', { optionId: rest[2].id });
    rest[2].socket.disconnect();
    await waitFor(boss, (s) => s.phase === 'result');
    assert(boss.state!.result!.accused === rest[2].id, 'the vote is counted without the disconnected player');
  }
  bots.forEach((b) => b.socket.disconnect());
  console.log('All checks passed.');
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
