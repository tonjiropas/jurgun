/** Plays คำต้องห้าม with bots and checks the rules, scores and secrets. Usage: npm run simulate:word */
import type { WordLevel, WordState } from '../lib/types';
import { HINTS } from '../lib/hints';
import { TOPICS, WORDS } from '../lib/words';
import { assert, Bot, run, same, sleep } from './bots';

async function main() {
  for (const [level, words] of Object.entries(WORDS)) assert(new Set(words).size === words.length && words.every((w) => w && w === w.trim()), `${level}: ${words.length} different words`);
  const levels = [...WORDS.easy, ...WORDS.medium, ...WORDS.hard];
  assert(new Set(levels).size === levels.length, 'no word is in two levels');
  assert(Object.values(TOPICS).every((t) => new Set(t).size === t.length), 'different topics');
  assert(Object.values(WORDS).flat().every((w) => HINTS.get(w) && !HINTS.get(w)!.includes(w)), 'every word has a hint that does not contain it');
  const bots = ['A', 'B', 'C', 'D', 'E'].map((n) => new Bot<WordState>(n));
  const [host, b, c, d, late] = bots;
  const { code } = await host.create('word');
  await b.join(code!);
  assert(!(await host.emit('start')).ok, 'two players are not enough');
  await c.join(code!);
  await d.join(code!);
  await host.emit('settings', { rounds: 2, minutes: 99 });
  assert(host.state.settings.rounds === 2 && host.state.settings.minutes === 15, 'settings are kept within limits');
  assert(host.state.settings.level === 'easy' && !(await b.emit('settings', { level: 'hard' })).ok, 'easy to begin with, and only the host changes it');
  await host.emit('settings', { level: 'toString' });
  assert(host.state.settings.level === 'easy', 'unknown categories are ignored');
  await host.emit('settings', { level: 'hard' });
  // everything each phone was ever told, with the word that was secret to it at the time
  const four = [host, b, c, d];
  await host.emit('start');
  for (const x of four) await x.until((s) => s.phase === 'talk');
  const wordOf = (x: Bot<WordState>) => four.find((y) => y !== x)!.state.words[x.id];
  const secret = () => {
    for (const x of four) {
      const text = JSON.stringify({ ...x.state, topic: '' });
      const own = wordOf(x);
      if (Object.keys(x.state.hints!).length !== 3 || x.id in x.state.hints! || Object.values(x.state.hints!).some((h) => !h || h === HINTS.get(own) || h.includes(own))) throw new Error(`FAIL: hints for ${x.name}`);
      if (x.id in x.state.words || text.includes(JSON.stringify(wordOf(x))) || x.state.claims.some((q) => q.targetId === x.id)) throw new Error(`FAIL: ${x.name} was told a secret`);
    }
  };
  secret();
  assert(new Set(four.map(wordOf)).size === 4 && four.every((x) => Object.keys(x.state.words).length === 3), 'a different word each; everyone sees the others’ but not their own');

  const first = wordOf(b);
  assert(!(await host.emit('claim', { targetId: host.id })).ok, "can't catch yourself");
  assert((await host.emit('claim', { targetId: b.id })).ok, 'A catches B');
  await c.until((s) => s.claims.length === 1);
  await sleep(100);
  secret();
  assert(b.state.claims.length === 0, 'B is not told');
  const claimId = c.state.claims[0].id;
  assert(!(await d.emit('claim', { targetId: b.id })).ok, 'one catch at a time per player');
  assert(!(await host.emit('judge', { targetId: b.id, claimId, yes: true })).ok, "A can't confirm it alone");
  assert(!(await b.emit('judge', { targetId: b.id, claimId, yes: false })).ok, 'nor can B get out of it');
  await c.emit('judge', { targetId: b.id, claimId, yes: true });
  await b.until((s) => s.catches.length === 1);
  await sleep(100);
  assert(b.state.catches[0].word === first && wordOf(b) !== first, 'confirmed: B learns the word and gets a new one');
  assert(host.state.players.find((p) => p.id === host.id)!.score === 500, 'A gets 500');
  secret();
  assert(!(await d.emit('judge', { targetId: b.id, claimId, yes: true })).ok && b.state.catches.length === 1, 'it only counts once');

  await d.emit('claim', { targetId: c.id });
  await b.until((s) => s.claims.length === 1);
  await b.emit('judge', { targetId: c.id, claimId: b.state.claims[0].id, yes: false });
  await d.until((s) => s.claims.length === 0);
  assert(d.state.catches.length === 1, 'turned down: nothing happens');
  await d.emit('claim', { targetId: c.id });
  await d.until((s) => s.claims.length === 1);
  await d.emit('judge', { targetId: c.id, claimId: d.state.claims[0].id, yes: false });
  await d.until((s) => s.claims.length === 0);
  assert(true, 'and can be taken back');
  await d.emit('claim', { targetId: host.id });
  await d.until((s) => s.claims.length === 1);
  await d.until((s) => s.claims.length === 0, 17_000);
  assert(d.state.catches.length === 1, 'or runs out after 15 seconds');

  const topic = host.state.topic;
  await b.emit('topic');
  await host.until((s) => s.topic !== topic);
  assert(true, 'a new topic for everyone');
  await late.join(code!);
  await late.until((s) => s.phase === 'talk');
  assert(!late.state.playing.includes(late.id) && !(await late.emit('claim', { targetId: b.id })).ok, 'someone who joins halfway waits');

  await host.emit('advance');
  await host.until((s) => s.phase === 'result');
  assert(same(host.state.gained, { [host.id]: 1500, [c.id]: 1000, [d.id]: 1000 }), 'not caught all round: 1000 more');
  await host.emit('advance');
  for (const x of bots) await x.until((s) => s.phase === 'talk' && s.round === 2);
  assert(late.state.playing.length === 5 && host.state.catches.length === 0, 'round 2 starts fresh with everyone');
  await b.emit('leave'); await c.emit('leave');
  await host.until((s) => s.players.length === 3);
  assert(host.state.phase === 'talk', 'three are enough to go on');
  await d.emit('leave');
  await host.until((s) => s.phase === 'result');
  assert(true, 'two are not');
  await host.emit('advance');
  await host.until((s) => s.phase === 'final');
  await host.emit('advance');
  await host.until((s) => s.phase === 'lobby');
  assert(host.state.players.every((p) => p.score === 0), 'back to the lobby from zero');
  await b.join(code!); await c.join(code!);
  for (const level of Object.keys(WORDS) as WordLevel[]) {
    await host.emit('settings', { level, rounds: 1 });
    await host.emit('start');
    for (const x of [host, b]) await x.until((s) => s.phase === 'talk' && s.settings.level === level);
    const shown = [...Object.values(host.state.words), ...Object.values(b.state.words)];
    assert(shown.length >= 4 && shown.every((w) => WORDS[level].includes(w)) && TOPICS[level].includes(host.state.topic!), `${level}: words and topic come from that category`);
    for (const phase of ['result', 'final', 'lobby']) { await host.emit('advance'); await host.until((s) => s.phase === phase); }
  }
}
run(main);
