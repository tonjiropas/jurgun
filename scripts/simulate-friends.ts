/**
 * Plays a full "รู้จักเพื่อน" game with 4 bots (4 players x 3 turns = 12 rounds).
 * MODE=icebreak, love, blunder, school, money, future or choose plays the same game with other questions.
 * Usage: npm run simulate:friends   (server at http://localhost:3000)
 */
import { io, type Socket } from 'socket.io-client';
import { FRIEND_DECK } from '../lib/decks';
import { NAME } from '../lib/tease';
import { ICE_DECK } from '../lib/icebreak';
import { GUESS_DECKS } from '../lib/more-guess';
import type { Ack, ClientState } from '../lib/types';

const URL = process.env.URL ?? 'http://localhost:3000';
const MODE = process.env.MODE ?? 'friends';
const DECK = { friends: FRIEND_DECK, icebreak: ICE_DECK, ...GUESS_DECKS }[MODE]!;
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
    socket.on('disconnect', (why) => why !== 'io client disconnect' && console.log(`  !!  ${name} lost the connection: ${why}`));
    return b;
  });
  await Promise.all(bots.map((b) => new Promise((r) => b.socket.on('connect', () => r(null)))));
  const [host] = bots;
  const { code } = await emit(host, 'create', { name: 'A', playerId: host.id });
  for (const b of bots.slice(1)) await emit(b, 'join', { code, name: b.name, playerId: b.id });
  assert((await emit(host, 'settings', { mode: MODE, turns: 3 })).ok, `switched to ${MODE} mode, 3 turns each`);
  // profile photos: a JPEG is shared as an address everyone can load; anything else is refused
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('test photo')]);
  const asUrl = (b: Buffer, type = 'jpeg') => `data:image/${type};base64,${b.toString('base64')}`;
  assert((await emit(bots[1], 'photo', { photo: asUrl(jpeg) })).ok, 'B added a photo');
  const shown = (await waitFor(host, (s) => !!s.players[1].photo)).players[1].photo!;
  const got = await fetch(URL + shown);
  assert(got.headers.get('content-type') === 'image/jpeg' && Buffer.from(await got.arrayBuffer()).equals(jpeg), 'others can load it');
  assert(!(await emit(bots[1], 'photo', { photo: asUrl(Buffer.from('<svg/>'), 'svg+xml') })).ok, 'non-JPEG refused');
  assert(!(await emit(bots[1], 'photo', { photo: asUrl(Buffer.concat([jpeg, Buffer.alloc(90_000)])) })).ok, 'oversized photo refused');
  assert((await emit(bots[1], 'photo', { photo: '' })).ok, 'B removed the photo');
  await waitFor(host, (s) => !s.players[1].photo);
  assert((await fetch(URL + shown)).status === 404, 'removed photo is gone');
  assert((await emit(bots[1], 'photo', { photo: '🐼' })).ok, 'B picked an emoji instead');
  await waitFor(host, (s) => s.players[1].face === '🐼' && !s.players[1].photo);
  assert((await emit(bots[1], 'photo', { photo: asUrl(jpeg) })).ok && !(await waitFor(host, (s) => !!s.players[1].photo)).players[1].face, 'a photo replaces the emoji');
  assert(!(await emit(bots[1], 'photo', { photo: 'hello' })).ok, 'other text refused');
  assert((await emit(host, 'start')).ok, 'game started');
  const byId = (id?: string) => bots.find((b) => b.id === id)!;

  const s1 = await waitFor(host, (s) => s.phase === 'answer' && s.round === 1);
  assert(s1.totalRounds === 12, '4 players x 3 turns = 12 rounds');

  const found: Record<string, number> = {}, liar: Record<string, number> = {}, fooled: Record<string, number> = {}, pairs: Record<string, number> = {};
  let cutId = '';
  for (let round = 1; round <= 12; round++) {
    const s = await waitFor(host, (s) => s.phase === 'answer' && s.round === round);
    const subject = byId(s.subjectId);
    assert(subject.name === NAMES[(round - 1) % 4], `round ${round}: host is ${subject.name} (rotation)`);
    const coming = Array.from({ length: Math.min(4, 12 - round) }, (_, i) => NAMES[(round + i) % 4]);
    assert(s.upNext!.map((id) => byId(id).name).join() === coming.join(), `up next: ${coming.join(' ') || 'nobody, last turn'}`);
    console.log(`      ${round}. ${s.prompt}`);
    if (!s.prompt!.includes(NAME) || s.targetName !== subject.name) throw new Error('FAIL: the question does not name the host');
    if (!DECK.questions.some((q) => q.prompt === s.prompt) || s.deckName !== DECK.name || !s.pic) throw new Error('FAIL: question from the wrong deck');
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

    if (round === 1) {
      // B plays both cards; C bets, then takes the bet back
      const [p, q] = [others[0], others[1]];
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
      assert(!(await emit(subject, 'card', { card: 'cut' })).ok, 'round host cannot play cards');
    }

    for (const b of others) {
      if (!v.voters!.includes(b.id)) continue;
      // on a real network each player's update arrives at its own moment
      const own = await waitFor(b, (s) => s.phase === 'vote' && s.round === round);
      const opts = own.options!.filter((o) => !o.mine && !o.cut);
      const pick = opts[Math.floor(Math.random() * opts.length)];
      assert((await emit(b, 'vote', { optionId: pick.id })).ok, `${b.name} voted "${pick.text}"`);
    }
    const r = await waitFor(host, (s) => s.phase === 'reveal' && s.round === round);
    if (round === 1) {
      assert(!r.reveal!.find((o) => o.id === cutId)!.isTruth, 'the cut answer was wrong');
      assert(r.bets!.length === 1, 'one bet counted');
      assert(!(await emit(bots[1], 'card', { card: 'bet' })).ok, 'cards only work while voting');
    }
    if (round === 2 && bots[1].state!.myCards) assert(!bots[1].state!.myCards.bet && !bots[1].state!.myCards.cut, 'used cards stay used');
    const tally = (m: Record<string, number>, id: string) => (m[id] = (m[id] ?? 0) + 1);
    for (const m of r.matched ?? []) { tally(found, m); tally(pairs, [m, r.subjectId].sort().join('+')); }
    for (const o of r.reveal!) for (const voter of o.voters) {
      if (o.isTruth) { tally(found, voter); if (r.subjectId) tally(pairs, [voter, r.subjectId].sort().join('+')); }
      else { tally(fooled, voter); for (const a of o.authors) if (a !== 'bot' && a !== voter) tally(liar, a); }
    }
    const truthOpt = r.reveal!.find((o) => o.isTruth)!;
    assert(truthOpt.text === truth, 'truth option is the host\'s answer');
    assert(r.reveal!.some((o) => o.isBot && o.authors[0] === 'bot'), 'bot decoy present');
    const expected: Record<string, number> = {};
    for (const m of r.matched ?? []) expected[m] = 1000;
    for (const o of r.reveal!) for (const voter of o.voters) {
      const bet = r.bets!.includes(voter);
      if (o.isTruth) expected[voter] = (expected[voter] ?? 0) + (bet ? 2000 : 1000);
      else if (bet) expected[voter] = (expected[voter] ?? 0) - 1000;
      if (!o.isTruth) for (const a of o.authors) if (a !== 'bot') expected[a] = (expected[a] ?? 0) + 500;
    }
    assert(JSON.stringify(Object.entries(expected).sort()) === JSON.stringify(Object.entries(r.gained!).sort()), 'points match (host scores nothing)');
    assert(!r.gained![subject.id], 'host got 0 points this round');
    await emit(host, 'advance');
    await waitFor(host, (s) => s.phase === (round === 12 ? 'final' : 'scores'));
    if (round < 12) await emit(host, 'advance');
  }
  const top = (m: Record<string, number>) => Object.keys(m).filter((k) => m[k] === Math.max(...Object.values(m))).sort().join(' ');
  const wonBy = (id: string) => (host.state!.awards!.find((a) => a.id === id)?.winners ?? []).map((w) => [...w].sort().join('+')).sort().join(' ');
  for (const [id, m] of Object.entries({ knows: found, liar, fooled, pair: pairs })) assert(wonBy(id) === top(m), `title "${id}" matches the votes`);
  console.log('\nFinal:', host.state!.players.map((p) => `${p.name}=${p.score}`).join(' '));
  bots.forEach((b) => b.socket.disconnect());
  console.log('All checks passed.');
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
