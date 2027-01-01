/** Plays ใบ้ฝัน with bots and checks the rules, scores and secrets. Usage: npm run simulate:dream */
import { existsSync } from 'node:fs';
import { CARD_COUNT, DreamRoom } from '../lib/dream';
import type { DreamState } from '../lib/types';
import { assert, Bot, run, same, sleep } from './bots';

type B = Bot<DreamState>;

/** Thousands of random moves on a room in this process: no card may ever be lost or doubled. */
function cards() {
  for (let game = 0; game < 40; game++) {
    const room = new DreamRoom('0000', () => {});
    const all = room as unknown as { deck: number[]; discard: number[]; hands: Map<string, number[]>; laid: Map<string, number>; hostId: string; tellerId: string; startVote(): void };
    let next = 0;
    const add = () => room.join(`player-${next}`, `P${next++}`);
    for (let i = 0; i < 3 + (game % 10); i++) add();
    room.start(room.hostId);
    for (let step = 0; step < 150 && room.phase !== 'final'; step++) {
      const ids = [...room.players.keys()];
      const id = ids[Math.floor(Math.random() * ids.length)];
      const dice = Math.random();
      if (dice < 0.03) add();
      else if (dice < 0.06 && ids.length > 3) room.remove(id);
      else if (dice < 0.1) room.disconnect(id);
      else if (dice < 0.16) room.join(id, '');
      else if (room.phase === 'clue' && dice < 0.9) room.tell(all.tellerId, all.hands.get(all.tellerId)![0], 'x');
      else if (room.phase === 'pick' && dice < 0.8) room.pick(id, room.viewFor(id).hand[0]);
      else if (room.phase === 'vote' && dice < 0.8) room.vote(id, String(room.viewFor(id).table!.find((t) => !t.mine)?.card));
      else room.advance(room.hostId);
      const inHand = [...all.hands.values()].flat().filter((c) => c > 0);
      const laid = (room.phase === 'pick' ? [] : [...all.laid.values()]);
      const every = [...all.deck, ...all.discard, ...inHand, ...laid];
      if (every.length !== CARD_COUNT || new Set(every).size !== CARD_COUNT) throw new Error(`FAIL: ${every.length} cards, ${new Set(every).size} different, in ${room.phase}`);
    }
    room.dispose();
  }
  assert(true, 'random games with people coming and going never lose or double a card');
}

/** After a round, everyone has the same cards in the same places, except one new card where the played one was. */
function keepsHand() {
  const room = new DreamRoom('0000', () => {});
  const ids = ['player-a', 'player-b', 'player-c', 'player-d'];
  ids.forEach((id) => room.join(id, id));
  const all = room as unknown as { tellerId: string; startVote(): void };
  const hand = (id: string) => room.viewFor(id).hand;
  room.start(ids[0]);
  assert(ids.every((id) => room.viewFor(id).newCard === undefined), 'first round: no card is marked as new');
  for (let round = 1; round <= 6; round++) {
    const before = new Map(ids.map((id) => [id, [...hand(id)]]));
    const played = new Map<string, number>();
    const spot = round % 6;
    room.tell(all.tellerId, before.get(all.tellerId)![spot], 'x');
    played.set(all.tellerId, before.get(all.tellerId)![spot]);
    for (const id of ids) if (id !== all.tellerId) { room.pick(id, before.get(id)![spot]); played.set(id, before.get(id)![spot]); }
    all.startVote();
    room.advance(room.hostId);
    // one phone locks between rounds
    room.disconnect('player-d');
    room.advance(room.hostId);
    room.join('player-d', '');
    const same = ids.filter((id) => id !== 'player-d').every((id) => hand(id).length === 6 && hand(id).every((c, i) => (c === before.get(id)![i]) === (i !== spot)) && room.viewFor(id).newCard === hand(id)[spot]);
    if (!same) throw new Error(`FAIL: round ${round} changed more than the played card`);
    // the one who was away sits this round out and gets their card in the next
    room.advance(room.hostId);
    room.advance(room.hostId);
    if (room.phase === 'final') break;
    const back = before.get('player-d')!;
    if (hand('player-d').length !== 6 || !hand('player-d').every((c, i) => (c === back[i]) === (i !== spot))) throw new Error('FAIL: a player who came back lost their cards');
  }
  room.dispose();
  assert(true, 'five cards stay in place and one new card replaces the played one, also after a dropped connection');
}

async function main() {
  assert(Array.from({ length: CARD_COUNT }, (_, i) => existsSync(new URL(`../public/cards/${i + 1}.webp`, import.meta.url))).every(Boolean), 'every picture exists');
  cards();
  keepsHand();
  const bots = ['A', 'B', 'C', 'D', 'E'].map((n) => new Bot<DreamState>(n));
  const [host] = bots;
  const { code } = await host.create('dream');
  await bots[1].join(code!);
  assert(!(await host.emit('start')).ok, 'two players are not enough');
  await bots[2].join(code!);
  await bots[3].join(code!);
  assert(!(await bots[1].emit('settings', { turns: 1 })).ok && (await host.emit('settings', { turns: 1 })).ok, 'only the host changes settings');
  assert(!(await host.emit('answer', { text: 'x' })).ok && !(await host.emit('claim', { targetId: bots[1].id })).ok, "other games' moves are refused");
  await host.emit('start');
  const four = bots.slice(0, 4);
  const total: Record<string, number> = Object.fromEntries(bots.map((b) => [b.id, 0]));

  /** Up to the vote. Returns who told the story and where each card on the table came from. */
  const lay = async (round: number, players: B[]) => {
    for (const b of players) await b.until((s) => s.phase === 'clue' && s.round === round);
    const teller = players.find((b) => b.id === b.state.tellerId)!;
    const others = players.filter((b) => b !== teller);
    assert(players.every((b) => b.state.hand.length === 6) && new Set(players.flatMap((b) => b.state.hand)).size === players.length * 6, `round ${round}: six different cards each`);
    const card = teller.state.hand[2];
    assert(!(await others[0].emit('tell', { card: others[0].state.hand[0], clue: 'x' })).ok && !(await teller.emit('tell', { card: others[0].state.hand[0], clue: 'x' })).ok && !(await teller.emit('tell', { card, clue: '  ' })).ok, 'only the storyteller, with their own card and a hint');
    await teller.emit('tell', { card, clue: 'ความคิดถึง' });
    for (const b of players) await b.until((s) => s.phase === 'pick');
    if (others.some((b) => b.state.myCard || b.state.table)) throw new Error('FAIL: a card was shown too early');
    const from: Record<number, B> = { [card]: teller };
    assert(!(await teller.emit('pick', { card: teller.state.hand[0] })).ok && !(await others[0].emit('pick', { card })).ok && !(await others[0].emit('pick')).ok, 'wrong picks are refused');
    for (const b of others) {
      const mine = b.state.hand[0];
      await b.emit('pick', { card: mine });
      from[mine] = b;
    }
    for (const b of players) await b.until((s) => s.phase === 'vote');
    for (const b of players) {
      if (/ownerId|ownerName|voters/.test(JSON.stringify(b.state)) || b.state.table!.some((t) => t.mine !== (from[t.card] === b))) throw new Error('FAIL: owners leaked');
    }
    assert(host.state.table!.length === players.length, `${host.state.table!.length} cards on the table, and nobody is told whose they are`);
    assert(!(await teller.emit('vote', { optionId: String(others[0].state.hand[0]) })).ok && !(await others[0].emit('vote', { optionId: String(others[0].state.myCard) })).ok, "the storyteller can't guess, and nobody chooses their own");
    return { teller, others, card };
  };
  const result = async (round: number, expected: Record<string, number>, msg: string) => {
    const s = await host.until((s) => s.phase === 'result' && s.round === round);
    assert(same(s.gained, expected), msg);
    for (const [id, n] of Object.entries(expected)) total[id] += n;
    assert(s.players.every((p) => p.score === total[p.id]), 'totals add up');
    return s;
  };
  const tellers = new Set<string>();

  { // some find it
    const { teller, others: [a, b, c], card } = await lay(1, four);
    tellers.add(teller.id);
    await a.emit('vote', { optionId: String(card) });
    await b.emit('vote', { optionId: String(a.state.myCard) });
    await c.emit('vote', { optionId: String(a.state.myCard) });
    const s = await result(1, { [a.id]: 2000, [teller.id]: 1000 }, 'found by some: storyteller, finder and decoys score');
    assert(s.table!.find((t) => t.card === card)!.ownerId === teller.id && s.table!.find((t) => t.card === card)!.voters![0] === a.id, 'the result shows whose card it was');
  }
  await host.emit('advance');
  { // everyone finds it
    const { teller, others, card } = await lay(2, four);
    tellers.add(teller.id);
    for (const b of others) await b.emit('vote', { optionId: String(card) });
    await result(2, Object.fromEntries(others.map((b) => [b.id, 1000])), 'found by all: nothing for the storyteller');
  }
  await host.emit('advance');
  { // nobody finds it; someone joins halfway
    const { teller, others: [a, b, c] } = await lay(3, four);
    tellers.add(teller.id);
    await bots[4].join(code!);
    await bots[4].until((s) => s.phase === 'vote');
    assert(bots[4].state.hand.length === 0 && !(await bots[4].emit('vote', { optionId: '1' })).ok, 'someone who joins halfway waits');
    await a.emit('vote', { optionId: String(b.state.myCard) });
    await b.emit('vote', { optionId: String(a.state.myCard) });
    await c.emit('vote', { optionId: String(a.state.myCard) });
    await result(3, { [a.id]: 1000, [b.id]: 500 }, 'found by nobody: only the decoys score');
  }
  await host.emit('advance');
  { // storyteller leaves
    for (const b of bots) await b.until((s) => s.phase === 'clue' && s.round === 4);
    const teller = bots.find((b) => b.id === b.state.tellerId)!;
    assert(!tellers.has(teller.id), 'the storyteller changes every round');
    await teller.emit('leave');
    const rest = bots.filter((b) => b !== teller);
    await rest[0].until((s) => s.phase === 'result');
    assert(rest[0].state.skipped && same(rest[0].state.gained, {}), 'the storyteller leaves: the round is skipped');
    const boss = rest.find((b) => b.id === b.state.hostId)!;
    await boss.emit('advance');
    await boss.until((s) => s.phase === 'final');
    // three players: one of them goes quiet
    await rest.find((b) => b !== boss)!.emit('leave');
    await boss.emit('advance');
    await boss.emit('start');
    const three = rest.filter((b) => b === boss || b.state.phase !== 'final').filter((b) => b.state.players.some((p) => p.id === b.id));
    await boss.until((s) => s.phase === 'clue' && s.players.length === 3);
    await sleep(200);
    const here = three.filter((b) => boss.state.players.some((p) => p.id === b.id));
    const t = here.find((b) => b.id === boss.state.tellerId)!;
    await t.emit('tell', { card: t.state.hand[0], clue: 'เงียบ' });
    await boss.until((s) => s.phase === 'pick');
    const [x, y] = here.filter((b) => b !== t);
    await x.emit('pick', { card: x.state.hand[0] });
    y.socket.disconnect();
    const s = await t.until((s) => s.phase === 'vote');
    assert(s.table!.length === 3, 'three players, one card each, also for someone who drops out');
    await x.emit('vote', { optionId: String(s.table!.find((q) => q.mine)!.card) });
    await t.until((s) => s.phase === 'result');
    assert(same(t.state.gained, { [x.id]: 1000 }), 'and is not waited for');
  }
}
run(main);
