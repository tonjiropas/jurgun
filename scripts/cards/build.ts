/**
 * Draws the picture cards into public/cards. Usage: npm run cards, or npm run cards 12 40 for a few of them.
 * Each scene is an SVG. Chrome adds light, shadow and paper grain, and saves it as a small WebP picture.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { finish, resetIds, W, H } from './draw';
import { SCENES as FIRST } from './scenes';
import { SECOND_LOOKS } from './second-looks';
import { DEEPER } from './scenes-101';
import { DEEPER_STILL } from './scenes-149';
import { MARKETS } from './scenes-201';
import { ROOFTOPS } from './scenes-226';
import { WORKSHOPS } from './scenes-251';
import { WONDERS } from './scenes-276';

const SCENES = [...FIRST, ...DEEPER, ...DEEPER_STILL, ...MARKETS, ...ROOFTOPS, ...WORKSHOPS, ...WONDERS];

const out = new URL('../../public/cards/', import.meta.url).pathname;
const chrome = [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((f) => f && existsSync(f));
if (!chrome) throw new Error('Drawing the cards needs Google Chrome (or set CHROME to its path)');
const wanted = process.argv.slice(2).map(Number);
const cards = SCENES.map((_, i) => i + 1).filter((id) => !wanted.length || wanted.includes(id));
const svgs = new Map(cards.map((id) => {
  resetIds();
  const body = SCENES[id - 1][1]() + (SECOND_LOOKS[id - 1]?.() ?? '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W * 2}" height="${H * 2}">${finish(body, id)}</svg>`;
  if (/NaN|undefined|\[object/.test(svg)) throw new Error(`card ${id} has a bad number`);
  return [id, svg];
}));

const page = `<script>(async () => {
  const work = ${JSON.stringify(cards)};
  const one = async () => { for (let id; (id = work.shift()); ) {
    const img = new Image(); img.src = '/' + id + '.svg'; await img.decode();
    const cv = document.createElement('canvas'); cv.width = 720; cv.height = 1080;
    const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.filter = 'saturate(0.9) contrast(1.06)';
    g.drawImage(img, 0, 0, 720, 1080);
    const blob = await new Promise((done) => cv.toBlob(done, 'image/webp', 0.8));
    await fetch('/' + id, { method: 'POST', body: blob });
  } };
  await Promise.all([one(), one(), one(), one()]);
  await fetch('/done', { method: 'POST' });
})().catch((e) => fetch('/error', { method: 'POST', body: String(e) }))</script>`;

mkdirSync(out, { recursive: true });
const profile = mkdtempSync(join(tmpdir(), 'cards-'));
let size = 0;
let largest = 0;
const server = createServer((req, res) => {
  const name = req.url!.slice(1);
  if (req.method === 'GET') {
    const svg = svgs.get(parseInt(name));
    res.writeHead(svg || !name ? 200 : 404, { 'content-type': svg ? 'image/svg+xml' : 'text/html' }).end(svg ?? (name ? '' : page));
    return;
  }
  const parts: Buffer[] = [];
  req.on('data', (b) => parts.push(b)).on('end', () => {
    res.end();
    const body = Buffer.concat(parts);
    if (Number(name)) {
      writeFileSync(`${out}${name}.webp`, body);
      size += body.length;
      largest = Math.max(largest, body.length);
      return;
    }
    console.log(name === 'done' ? `${cards.length} cards, ${Math.round(size / 1024)} KB, largest ${Math.round(largest / 1024)} KB` : `Failed: ${body}`);
    process.exitCode = name === 'done' ? 0 : 1;
    server.close();
    browser.on('exit', () => rmSync(profile, { recursive: true, force: true, maxRetries: 5 })).kill();
  });
});
let browser: ChildProcess;
server.listen(0, '127.0.0.1', () => {
  const { port } = server.address() as { port: number };
  browser = spawn(chrome, ['--headless=new', '--no-first-run', `--user-data-dir=${profile}`, `http://127.0.0.1:${port}/`], { stdio: 'ignore' });
});
