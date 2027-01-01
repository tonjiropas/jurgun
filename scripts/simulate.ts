/**
 * Plays a full Jurgun game with bots against a running server.
 * Usage: npm run simulate            (server at http://localhost:3000)
 *        URL=http://host:port npm run simulate
 */
import { io, type Socket } from 'socket.io-client';
import type { Ack, ClientState } from '../lib/types';

const URL = process.env.URL ?? 'http://localhost:3000';
const NAMES = ['Ana', 'Bo', 'Cy', 'Dee'];
const ROUNDS = 3;

interface Bot { name: string; id: string; socket: Socket; state?: ClientState }

const emit = (b: Bot, ev: string, payload: unknown = {}) =>
  new Promise<Ack>((res) => b.socket.emit(ev, payload, (a: Ack) => res(a)));

const waitFor = (b: Bot, pred: (s: ClientState) => boolean, ms = 10_000) =>
  new Promise<ClientState>((res, rej) => {
    if (b.state && pred(b.state)) return res(b.state);
    const t = setTimeout(() => rej(new Error(`${b.name} timed out waiting`)), ms);
    const on = (s: ClientState) => {
      if (pred(s)) { clearTimeout(t); b.socket.off('state', on); res(s); }
    };
    b.socket.on('state', on);
  });

function assert(cond: unknown, msg: string) {
  if (!cond) throw new Error('FAIL: ' + msg);
  console.log('  ok  ' + msg);
}

async function main() {
  const bots: Bot[] = NAMES.map((name, i) => {
    const socket = io(URL, { transports: ['websocket'], forceNew: true });
    const b: Bot = { name, id: `bot-${i}-${Math.random().toString(36).slice(2, 10)}`, socket };
    socket.on('state', (s: ClientState) => (b.state = s));
    return b;
  });
  await Promise.all(bots.map((b) => new Promise((r) => b.socket.on('connect', () => r(null)))));
  const [host, ...rest] = bots;

  const created = await emit(host, 'create', { name: host.name, playerId: host.id });
  assert(created.ok && created.code?.length === 4, `room created (${created.code})`);
  const code = created.code!;

  const bad = await emit(rest[0], 'join', { code: 'NONE', name: 'x', playerId: rest[0].id });
  assert(!bad.ok, 'joining a missing room is rejected');
  const dup = await emit(rest[0], 'join', { code, name: 'ana', playerId: rest[0].id });
  assert(!dup.ok, 'duplicate names are rejected');

  for (const b of rest) assert((await emit(b, 'join', { code, name: b.name, playerId: b.id })).ok, `${b.name} joined`);
  const notHost = await emit(rest[0], 'start');
  assert(!notHost.ok, 'non-host cannot start');
  assert((await emit(host, 'settings', { mode: 'classic', rounds: ROUNDS })).ok, `host chose classic mode, ${ROUNDS} rounds`);
  assert((await emit(host, 'start')).ok, 'game started');

  const found: Record<string, number> = {}, liar: Record<string, number> = {}, fooled: Record<string, number> = {}, pairs: Record<string, number> = {};
  let cutId = '';
  for (let round = 1; round <= ROUNDS; round++) {
    console.log(`\nRound ${round}`);
    const s = await waitFor(host, (s) => s.phase === 'answer' && s.round === round);
    console.log('  Q: ' + s.prompt);

    // Bo and Cy write the same fake to test merging; others unique.
    const fakes = ['totally made up', 'a suspicious goose', 'a suspicious goose', 'definitely real'];
    for (const [i, b] of bots.entries()) {
      const a = await emit(b, 'answer', { text: fakes[i] + (i === 0 ? ` ${round}` : '') });
      assert(a.ok, `${b.name} submitted a fake`);
    }
    const v = await waitFor(host, (s) => s.phase === 'vote');
    assert(v.options!.length === bots.length, `merged duplicate fakes: ${v.options!.length} options (3 fakes + truth)`);
    const mine = v.options!.find((o) => o.mine)!;
    assert(!(await emit(host, 'vote', { optionId: mine.id })).ok, 'cannot vote for own fake');

    if (round === 1) {
      // Ana plays both cards; Bo bets, then takes the bet back
      const [p, q] = [bots[0], bots[1]];
      assert((await emit(p, 'card', { card: 'cut' })).ok, `${p.name} played the cut card`);
      const cut = (await waitFor(p, (s) => s.options!.some((o) => o.cut))).options!.filter((o) => o.cut);
      assert(cut.length === 1 && !cut[0].mine, 'exactly one other answer was cut');
      cutId = cut[0].id;
      assert(!q.state!.options!.some((o) => o.cut), 'nobody else sees the cut');
      assert(!(await emit(p, 'vote', { optionId: cutId })).ok, 'cannot vote for the cut answer');
      assert(!(await emit(p, 'card', { card: 'cut' })).ok, 'cut card works once');
      assert((await emit(p, 'card', { card: 'bet' })).ok, `${p.name} bet`);
      assert((await emit(q, 'card', { card: 'bet' })).ok && (await emit(q, 'card', { card: 'bet' })).ok, `${q.name} bet and took it back`);
      assert(!(await emit(p, 'card', { card: 'nope' })).ok, 'unknown card rejected');
    }

    // Ana votes truth via peeking at nothing: bots vote randomly among others.
    for (const b of bots) {
      const opts = b.state!.options!.filter((o) => !o.mine && !o.cut);
      const pick = opts[Math.floor(Math.random() * opts.length)];
      assert((await emit(b, 'vote', { optionId: pick.id })).ok, `${b.name} voted "${pick.text}"`);
    }
    const r = await waitFor(host, (s) => s.phase === 'reveal');
    if (round === 1) {
      assert(!r.reveal!.find((o) => o.id === cutId)!.isTruth, 'the cut answer was wrong');
      assert(r.bets!.length === 1, 'one bet counted');
      assert(!(await emit(host, 'card', { card: 'bet' })).ok, 'cards only work while voting');
    }
    if (round === 2 && host.state!.myCards) assert(!host.state!.myCards.bet && !host.state!.myCards.cut, 'used cards stay used');
    const truth = r.reveal!.find((o) => o.isTruth)!;
    console.log('  A: ' + truth.text);
    const tally = (m: Record<string, number>, id: string) => (m[id] = (m[id] ?? 0) + 1);
    for (const m of r.matched ?? []) { tally(found, m); tally(pairs, [m, r.subjectId].sort().join('+')); }
    for (const o of r.reveal!) for (const voter of o.voters) {
      if (o.isTruth) { tally(found, voter); if (r.subjectId) tally(pairs, [voter, r.subjectId].sort().join('+')); }
      else { tally(fooled, voter); for (const a of o.authors) if (a !== 'bot' && a !== voter) tally(liar, a); }
    }
    // verify scoring
    const expected: Record<string, number> = {};
    for (const o of r.reveal!) for (const voter of o.voters) {
      const bet = r.bets!.includes(voter);
      if (o.isTruth) expected[voter] = (expected[voter] ?? 0) + (bet ? 2000 : 1000);
      else if (bet) expected[voter] = (expected[voter] ?? 0) - 1000;
      if (!o.isTruth) for (const a of o.authors) expected[a] = (expected[a] ?? 0) + 500;
    }
    assert(JSON.stringify(Object.entries(expected).sort()) === JSON.stringify(Object.entries(r.gained!).sort()), 'points match the votes');
    if (round === 1) {
      const bo = rest[0];
      const own = r.reveal!.find((o) => o.authors.includes(bo.id))!;
      const other = r.reveal!.find((o) => !o.authors.includes(bo.id))!;
      assert(!(await emit(bo, 'react', { optionId: own.id, emoji: '👍' })).ok, 'cannot react to own answer');
      assert((await emit(bo, 'react', { optionId: other.id, emoji: '👍' })).ok, 'Bo reacted 👍');
      const seen = await waitFor(host, (s) => s.reveal!.find((o) => o.id === other.id)!.reactions.find((x) => x.emoji === '👍')!.count === 1);
      assert(seen, 'host sees the reaction count');
      assert((await emit(bo, 'react', { optionId: other.id, emoji: '👍' })).ok, 'Bo toggled it off');
      await waitFor(host, (s) => s.reveal!.find((o) => o.id === other.id)!.reactions.find((x) => x.emoji === '👍')!.count === 0);
      assert(!(await emit(bo, 'react', { optionId: other.id, emoji: '💩' })).ok, 'unknown emoji rejected');
    }
    assert((await emit(host, 'advance')).ok, 'host advanced past reveal');
    await waitFor(host, (s) => s.phase === (round === ROUNDS ? 'final' : 'scores'));
    if (round < ROUNDS) assert((await emit(host, 'advance')).ok, 'host started next question');
  }

  const fin = host.state!;
  const top = (m: Record<string, number>) => Object.keys(m).filter((k) => m[k] === Math.max(...Object.values(m))).sort().join(' ');
  const wonBy = (id: string) => (fin.awards!.find((a) => a.id === id)?.winners ?? []).map((w) => [...w].sort().join('+')).sort().join(' ');
  for (const [id, m] of Object.entries({ knows: found, liar, fooled, pair: pairs })) assert(wonBy(id) === top(m), `title "${id}" matches the votes`);
  console.log('\nFinal scores:');
  [...fin.players].sort((a, b) => b.score - a.score).forEach((p) => console.log(`  ${p.name.padEnd(5)} ${p.score}`));

  // reconnect test: Bo drops and comes back with the same id
  rest[0].socket.disconnect();
  await waitFor(host, (s) => s.players.find((p) => p.name === 'Bo')?.connected === false);
  const s2 = io(URL, { transports: ['websocket'], forceNew: true });
  await new Promise((r) => s2.on('connect', () => r(null)));
  const back = await new Promise<Ack>((res) => s2.emit('join', { code, name: 'Bo', playerId: rest[0].id }, res));
  assert(back.ok, 'Bo reconnected with the same id and kept their seat');
  await waitFor(host, (s) => s.players.find((p) => p.name === 'Bo')?.connected === true);
  s2.disconnect();

  bots.forEach((b) => b.socket.disconnect());
  console.log('\nAll checks passed.');
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
