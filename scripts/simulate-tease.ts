/**
 * Plays a full "แซวเพื่อน" game with 4 bots (4 players x 2 questions = 8 rounds).
 * MODE=odd, fun, joke, survive, headline, office or party plays the same game with other questions.
 * Usage: npm run simulate:tease   (server at http://localhost:3000)
 */
import { io, type Socket } from 'socket.io-client';
import { TEASE_DECK } from '../lib/tease';
import { FUN_DECK } from '../lib/fun';
import { JOKE_DECK } from '../lib/joke';
import { ODD_DECK } from '../lib/odd';
import { VOTE_DECKS } from '../lib/more-vote';
import type { Ack, ClientState } from '../lib/types';

const URL = process.env.URL ?? 'http://localhost:3000';
const MODE = process.env.MODE ?? 'tease';
const DECK = { tease: TEASE_DECK, odd: ODD_DECK, fun: FUN_DECK, joke: JOKE_DECK, ...VOTE_DECKS }[MODE]!;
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
const same = (a: Record<string, number>, b: Record<string, number>) =>
  JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

async function main() {
  assert(DECK.questions.length === (MODE in VOTE_DECKS ? 30 : 50) && DECK.questions.every((q) => q.prompt.split('[ชื่อ]').length === 2), `${DECK.questions.length} questions, each with one place for the name`);
  const bots: Bot[] = NAMES.map((name, i) => {
    const socket = io(URL, { transports: ['websocket'], forceNew: true });
    const b: Bot = { name, id: `tbot-${i}-${Math.random().toString(36).slice(2, 10)}`, socket };
    socket.on('state', (s: ClientState) => (b.state = s));
    return b;
  });
  await Promise.all(bots.map((b) => new Promise((r) => b.socket.on('connect', () => r(null)))));
  const [host] = bots;
  const { code } = await emit(host, 'create', { name: 'A', playerId: host.id });
  assert(host.state!.settings.mode === 'friends', 'รู้จักเพื่อน is still the default mode');
  await emit(bots[1], 'join', { code, name: 'B', playerId: bots[1].id });
  assert((await emit(host, 'settings', { mode: MODE, turns: 2, rounds: 8 })).ok, `switched to ${DECK.name}, 8 rounds`);
  assert(!(await emit(host, 'start')).ok, 'two players are not enough');
  for (const b of bots.slice(2)) await emit(b, 'join', { code, name: b.name, playerId: b.id });
  assert((await emit(host, 'start')).ok, 'game started');

  const loved: Record<string, number> = {}, tops: Record<string, number> = {}, fans: Record<string, number> = {};
  const seen = new Set<string>();
  const add = (m: Record<string, number>, k: string, n = 1) => (m[k] = (m[k] ?? 0) + n);
  for (let round = 1; round <= 8; round++) {
    const s = await waitFor(host, (s) => s.phase === 'answer' && s.round === round);
    assert(s.totalRounds === 8 && s.targetName === NAMES[(round - 1) % 4] && !s.subjectId, `round ${round} is about ${s.targetName ?? 'nobody'}`);
    assert(DECK.questions.some((q) => q.prompt === s.prompt) && s.deckName === DECK.name && !!s.pic, 'question from the right deck');
    assert(!seen.has(s.prompt!), 'question not repeated');
    seen.add(s.prompt!);

    if (round === 5) {
      // nobody writes anything: the host can skip, and nothing is scored
      assert((await emit(host, 'advance')).ok, 'skipped a round without answers');
      await waitFor(host, (s) => s.phase === 'scores');
      await emit(host, 'advance');
      continue;
    }
    // round 3: C and D write the same thing, so they share one answer
    for (const b of bots) {
      const text = round === 3 && b.name > 'B' ? 'มุกเดียวกัน' : `มุกของ ${b.name} ${round}`;
      assert((await emit(b, 'answer', { text })).ok, `${b.name} wrote an answer`);
    }
    const v = await waitFor(host, (s) => s.phase === 'vote' && s.round === round);
    assert(v.options!.length === (round === 3 ? 3 : 4), `${v.options!.length} answers, no bot and no truth`);
    assert(!v.reveal && v.options!.every((o) => !('authors' in o)), 'authors stay hidden while voting');
    assert(v.voters!.length === 4, 'everyone votes, including the named player');
    assert(!(await emit(host, 'card', { card: 'cut' })).ok && !(await emit(host, 'card', { card: 'bet' })).ok, 'no special cards');
    await waitFor(bots[3], (s) => s.phase === 'vote' && s.round === round);
    assert(!(await emit(bots[3], 'vote', { optionId: bots[3].state!.options!.find((o) => o.mine)!.id })).ok, 'cannot vote for your own answer');
    for (const b of bots) {
      await waitFor(b, (s) => s.phase === 'vote' && s.round === round);
      const opts = b.state!.options!.filter((o) => !o.mine);
      assert((await emit(b, 'vote', { optionId: opts[Math.floor(Math.random() * opts.length)].id })).ok, `${b.name} voted`);
    }
    const r = await waitFor(host, (s) => s.phase === 'reveal' && s.round === round);
    const expected: Record<string, number> = {};
    const most = Math.max(...r.reveal!.map((o) => o.voters.length));
    for (const o of r.reveal!) {
      if (!!o.top !== (o.voters.length === most)) throw new Error('FAIL: favourite flag');
      for (const a of o.authors) {
        if (o.top) add(tops, a);
        for (const voter of o.voters) {
          add(expected, a, 500);
          add(loved, a);
          add(fans, [a, voter].sort().join('+'));
        }
      }
    }
    assert(same(expected, r.gained!), '+500 to the author for every vote, nothing else');
    await emit(host, 'advance');
    await waitFor(host, (s) => s.phase === (round === 8 ? 'final' : 'scores'));
    if (round < 8) await emit(host, 'advance');
  }
  const best = (m: Record<string, number>) => Object.keys(m).filter((k) => m[k] === Math.max(...Object.values(m))).sort().join(' ');
  const wonBy = (id: string) => (host.state!.awards!.find((a) => a.id === id)?.winners ?? []).map((w) => [...w].sort().join('+')).sort().join(' ');
  for (const [id, m] of Object.entries({ loved, top: tops, fans })) assert(wonBy(id) === best(m), `title "${id}" matches the votes`);
  assert(host.state!.awards!.length === 3, 'no truth-based titles');

  // the named player leaves mid-round: the question keeps their name and the game goes on
  await emit(host, 'advance');
  await emit(host, 'settings', { turns: 1 });
  assert((await emit(host, 'start')).ok, 'second game started');
  await emit(host, 'advance');
  await waitFor(host, (s) => s.phase === 'scores');
  await emit(host, 'advance');
  await waitFor(host, (s) => s.phase === 'answer' && s.round === 2);
  assert((await emit(host, 'kick', { playerId: bots[1].id, target: bots[1].id, id: bots[1].id })).ok, 'removed B while the question is about B');
  const k = await waitFor(host, (s) => s.players.length === 3);
  assert(k.targetName === 'B' && k.phase === 'answer', 'the round goes on (and still shows their name)');
  bots.forEach((b) => b.socket.disconnect());
  console.log('All checks passed.');
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
