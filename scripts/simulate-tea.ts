/** Plays ชาเย็น with bots and checks the rules, scores and secrets. Usage: npm run simulate:tea */
import type { TeaLevel, TeaState } from '../lib/types';
import { TEA_WORDS } from '../lib/teawords';
import { assert, Bot, run, same, sleep } from './bots';

async function main() {
  assert(Object.keys(TEA_WORDS).length === 12, 'twelve categories');
  for (const [level, words] of Object.entries(TEA_WORDS)) {
    const bad = [...words].filter(([w, h]) => !w || w !== w.trim() || !h || h.includes(w) || h.length > 90).map(([w]) => w);
    assert(bad.length === 0, `${level}: ${words.size} words, each with an idea that does not contain it ${bad}`);
  }
  const bots = ['A', 'B', 'C', 'D'].map((n) => new Bot<TeaState>(n));
  const [host, b, c, late] = bots;
  // everything each phone was told while it was guessing
  const told = new Map(bots.map((x) => [x, [] as string[]]));
  for (const x of bots) x.socket.on('state', (s: TeaState) => { if (s.phase === 'guess' && s.guesserId === x.id) told.get(x)!.push(JSON.stringify(s)); });
  const { code } = await host.create('tea');
  assert(!(await host.emit('start')).ok, 'one player is not enough');
  await b.join(code!);
  await c.join(code!);
  await host.emit('settings', { turns: 9, seconds: 999 });
  assert(host.state.settings.turns === 5 && host.state.settings.seconds === 60, 'settings are kept within limits');
  await host.emit('settings', { turns: 1, seconds: 30, level: 'toString' });
  assert(host.state.settings.level === 'general' && !(await b.emit('settings', { level: 'hard' })).ok, 'only the host picks a real category');
  await host.emit('start');
  const three = [host, b, c];
  for (const x of three) await x.until((s) => s.phase === 'ready');
  assert(host.state.totalRounds === 3, 'one turn each');

  const g1 = three.find((x) => x.id === host.state.guesserId)!;
  const [h1, h2] = three.filter((x) => x !== g1);
  assert(!(await h1.emit('go')).ok, 'only the guesser starts the clock');
  await g1.emit('go');
  for (const x of three) await x.until((s) => s.phase === 'guess');
  const first = h1.state.word!;
  assert(TEA_WORDS.general.has(first) && h2.state.word === first && h1.state.hint === TEA_WORDS.general.get(first), 'everyone else sees the same word, with a hint');
  assert(g1.state.word === undefined && g1.state.hint === undefined && g1.state.wordNo === undefined, 'the guesser does not');
  assert(!(await g1.emit('solve', { wordNo: h1.state.wordNo, got: true })).ok, "the guesser can't tap it");
  const no = h1.state.wordNo!;
  await Promise.all([h1.emit('solve', { wordNo: no, got: true }), h2.emit('solve', { wordNo: no, got: true })]);
  await h1.until((s) => s.wordNo === no + 1);
  await sleep(100);
  assert(h1.state.got === 1 && g1.state.lastGot === first && h1.state.word !== first, 'two taps count once, and a new word comes up');
  const skipped = h1.state.word!;
  await h1.emit('solve', { wordNo: no + 1, got: false });
  await h2.until((s) => s.wordNo === no + 2);
  const unfinished = h2.state.word!;
  assert(!told.get(g1)!.some((t) => t.includes(`"${skipped}"`) || t.includes(`"${unfinished}"`)), 'the guesser is not told skipped words either');
  for (const x of three) await x.until((s) => s.phase === 'pick', 35_000);
  assert(same(g1.state.words, [{ word: first, got: true }, { word: skipped, got: false }, { word: unfinished, got: false }]), 'time is up: everyone sees the words');
  assert(!(await h1.emit('vote', { optionId: h1.id })).ok && !(await g1.emit('vote', { optionId: g1.id })).ok, 'only the guesser picks, and not themselves');
  await g1.emit('vote', { optionId: h2.id });
  await host.until((s) => s.phase === 'result');
  assert(same(host.state.gained, { [g1.id]: 500, [h2.id]: 500 }) && host.state.bestId === h2.id, '500 a word, and 500 for the best clues');

  await late.join(code!);
  await host.until((s) => s.players.length === 4);
  assert(host.state.totalRounds === 4, 'someone who joins halfway gets a turn too');
  const said = new Set([first]);
  const guessed = new Set([g1.id]);
  while (host.state.phase !== 'final') {
    const round = host.state.round;
    await host.emit('advance');
    await host.until((s) => s.phase === 'final' || s.round > round);
    if ((host.state.phase as string) === 'final') break;
    const g = bots.find((x) => x.id === host.state.guesserId)!;
    guessed.add(g.id);
    await g.emit('go');
    const h = bots.find((x) => x !== g)!;
    await h.until((s) => s.phase === 'guess' && s.round === round + 1);
    for (let i = 0; i < 4; i++) {
      const s = await h.until((q) => q.phase === 'guess' && !said.has(q.word!));
      said.add(s.word!);
      await h.emit('solve', { wordNo: s.wordNo, got: false });
    }
    await host.emit('advance');
    await host.until((s) => s.phase === 'result');
  }
  assert(guessed.size === 4 && said.size === 13, 'everyone guessed once, no word came twice, and no words means nobody to thank');
  for (const [x, texts] of told) for (const t of texts) if ('word' in JSON.parse(t)) throw new Error(`FAIL: ${x.name} was told the word`);
  assert(true, 'no guesser was ever told a word');

  await host.emit('advance');
  await host.until((s) => s.phase === 'lobby');
  assert(host.state.players.every((p) => p.score === 0), 'back to the lobby from zero');
  for (const level of Object.keys(TEA_WORDS) as TeaLevel[]) {
    await host.emit('settings', { level });
    await host.emit('start');
    await host.until((s) => s.phase === 'ready');
    const g = bots.find((x) => x.id === host.state.guesserId)!;
    const h = bots.find((x) => x !== g)!;
    await g.emit('go');
    const s = await h.until((q) => q.phase === 'guess' && q.settings.level === level);
    if (!TEA_WORDS[level].has(s.word!)) throw new Error(`FAIL: ${level}`);
    while (host.state.phase !== 'lobby') { const { phase, round } = host.state; await host.emit('advance'); await host.until((q) => q.phase !== phase || q.round !== round); }
  }
  assert(true, 'all 12 categories work, and the host can skip any page');

  await host.emit('settings', { turns: 1 });
  await host.emit('start');
  await host.until((s) => s.phase === 'ready');
  const gone = bots.find((x) => x.id === host.state.guesserId)!;
  const stay = bots.filter((x) => x !== gone);
  await gone.emit('leave');
  await stay[0].until((s) => s.phase === 'ready' && s.guesserId !== gone.id);
  assert(true, 'the guesser leaves: the next one takes over');
  const g = stay.find((x) => x.id === stay[0].state.guesserId)!;
  const rest = stay.filter((x) => x !== g);
  await g.emit('go');
  await rest[0].until((s) => s.phase === 'guess');
  for (const x of rest) await x.emit('leave');
  await g.until((s) => s.phase === 'result');
  assert(true, 'nobody left to give clues: the turn ends');
  await g.emit('advance');
  await g.until((s) => s.phase === 'final');
}
run(main);
