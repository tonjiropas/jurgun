/**
 * Plays a full "รู้จักเพื่อน" game with 4 bots (4 players x 3 turns = 12 rounds).
 * Usage: npm run simulate:friends   (server at http://localhost:3000)
 */
import { io, type Socket } from 'socket.io-client';
import type { Ack, ClientState } from '../lib/types';

const URL = process.env.URL ?? 'http://localhost:3000';
const NAMES = ['A', 'B', 'C', 'D'];

interface Bot { name: string; id: string; socket: Socket; state?: ClientState }
const emit = (b: Bot, ev: string, payload: unknown = {}) => new Promise<Ack>((res) => b.socket.emit(ev, payload, (a: Ack) => res(a)));
const waitFor = (b: Bot, pred: (s: ClientState) => boolean, ms = 10_000) =>
  new Promise<ClientState>((res, rej) => {
    if (b.state && pred(b.state)) return res(b.state);
    const t = setTimeout(() => rej(new Error(`${b.name} timed out`)), ms);
    const on = (s: ClientState) => { if (pred(s)) { clearTimeout(t); b.socket.off('state', on); res(s); } };
    b.socket.on('state', on);
  });
function assert(cond: unknown, msg: string) {
  if (!cond) throw new Error('FAIL: ' + msg);
  console.log('  ok  ' + msg);
}

async function main() {
  const bots: Bot[] = NAMES.map((name, i) => {
    const socket = io(URL, { transports: ['websocket'], forceNew: true });
    const b: Bot = { name, id: `fbot-${i}-${Math.random().toString(36).slice(2, 10)}`, socket };
    socket.on('state', (s: ClientState) => (b.state = s));
    return b;
  });
  await Promise.all(bots.map((b) => new Promise((r) => b.socket.on('connect', () => r(null)))));
  const [host] = bots;
  const { code } = await emit(host, 'create', { name: 'A', playerId: host.id });
  for (const b of bots.slice(1)) await emit(b, 'join', { code, name: b.name, playerId: b.id });
  assert((await emit(host, 'settings', { mode: 'friends', turns: 3 })).ok, 'switched to friends mode, 3 turns each');
  assert((await emit(host, 'start')).ok, 'game started');
  const byId = (id?: string) => bots.find((b) => b.id === id)!;

  const s1 = await waitFor(host, (s) => s.phase === 'answer' && s.round === 1);
  assert(s1.totalRounds === 12, '4 players x 3 turns = 12 rounds');

  for (let round = 1; round <= 12; round++) {
    const s = await waitFor(host, (s) => s.phase === 'answer' && s.round === round);
    const subject = byId(s.subjectId);
    assert(subject.name === NAMES[(round - 1) % 4], `round ${round}: host is ${subject.name} (rotation)`);
    console.log(`      ${round}. ${s.prompt}`);
    const truth = `คำตอบจริงของ ${subject.name} ข้อ ${round}`;
    const others = bots.filter((b) => b !== subject);
    // round 2: the first guesser writes exactly the host's answer (with extra spaces)
    for (const [i, b] of others.entries()) {
      const text = round === 2 && i === 0 ? truth.replace(/ /g, '  ') : `หลอกจาก ${b.name} ${round}`;
      assert((await emit(b, 'answer', { text })).ok, `${b.name} wrote a fake`);
    }
    // vote phase must not start before the host answers
    await new Promise((r) => setTimeout(r, 900));
    assert(host.state!.phase === 'answer', 'still waiting for the round host');
    assert((await emit(subject, 'answer', { text: truth })).ok, `${subject.name} typed the real answer`);

    const v = await waitFor(host, (s) => s.phase === 'vote' && s.round === round);
    const expectFakes = round === 2 ? 2 : 3;
    assert(v.options!.length === expectFakes + 2, `${v.options!.length} options: ${expectFakes} fakes + bot decoy + truth`);
    assert(!v.voters!.includes(subject.id), 'host is not a voter');
    assert(!(await emit(subject, 'vote', { optionId: v.options![0].id })).ok, 'host cannot vote');
    if (round === 2) assert(v.matched!.length === 1 && !v.voters!.includes(others[0].id), 'exact match counted, that player skips voting');

    for (const b of others) {
      if (!v.voters!.includes(b.id)) continue;
      const opts = b.state!.options!.filter((o) => !o.mine);
      const pick = opts[Math.floor(Math.random() * opts.length)];
      assert((await emit(b, 'vote', { optionId: pick.id })).ok, `${b.name} voted "${pick.text}"`);
    }
    const r = await waitFor(host, (s) => s.phase === 'reveal' && s.round === round);
    const truthOpt = r.reveal!.find((o) => o.isTruth)!;
    assert(truthOpt.text === truth, 'truth option is the host\'s answer');
    assert(r.reveal!.some((o) => o.isBot && o.authors[0] === 'bot'), 'bot decoy present');
    const expected: Record<string, number> = {};
    for (const m of r.matched ?? []) expected[m] = 1000;
    for (const o of r.reveal!) for (const voter of o.voters) {
      if (o.isTruth) expected[voter] = (expected[voter] ?? 0) + 1000;
      else for (const a of o.authors) if (a !== 'bot') expected[a] = (expected[a] ?? 0) + 500;
    }
    assert(JSON.stringify(Object.entries(expected).sort()) === JSON.stringify(Object.entries(r.gained!).sort()), 'points match (host scores nothing)');
    assert(!r.gained![subject.id], 'host got 0 points this round');
    await emit(host, 'advance');
    await waitFor(host, (s) => s.phase === (round === 12 ? 'final' : 'scores'));
    if (round < 12) await emit(host, 'advance');
  }
  console.log('\nFinal:', host.state!.players.map((p) => `${p.name}=${p.score}`).join(' '));
  bots.forEach((b) => b.socket.disconnect());
  console.log('All checks passed.');
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
