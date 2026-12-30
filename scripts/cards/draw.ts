/** Small drawing kit for the picture cards: every shape returns a piece of SVG. */
export const W = 400;
export const H = 600;

const n = (v: number) => Math.round(v * 10) / 10;
const n2 = (v: number) => Math.round(v * 100) / 100;
export const c = (x: number, y: number, r: number, f: string, o = 1) => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${f}"${o < 1 ? ` opacity="${n2(o)}"` : ''}/>`;
export const e = (x: number, y: number, rx: number, ry: number, f: string, o = 1) => `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" fill="${f}"${o < 1 ? ` opacity="${n2(o)}"` : ''}/>`;
export const r = (x: number, y: number, w: number, h: number, f: string, rx = 0, o = 1) => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${f}"${rx ? ` rx="${rx}"` : ''}${o < 1 ? ` opacity="${n2(o)}"` : ''}/>`;
export const p = (d: string, f: string, o = 1) => `<path d="${d}" fill="${f}"${o < 1 ? ` opacity="${n2(o)}"` : ''}/>`;
export const l = (d: string, s: string, w = 4, o = 1) => `<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${o < 1 ? ` opacity="${n2(o)}"` : ''}/>`;
/** Place a drawing: moved, scaled, turned, and mirrored with a negative `flip`. */
export const at = (x: number, y: number, s: number, body: string, turn = 0, flip = 1) =>
  `<g transform="translate(${n(x)} ${n(y)})${turn ? ` rotate(${turn})` : ''} scale(${flip < 0 ? -s : s} ${s})">${body}</g>`;
export const many = (count: number, f: (i: number) => string) => Array.from({ length: count }, (_, i) => f(i)).join('');

/** The same "random" numbers every time, so a card never changes when it is drawn again. */
export function dice(seed: number) {
  let s = seed * 7919 + 13;
  return (min = 0, max = 1) => {
    s = (s * 16807) % 2147483647;
    return min + (s / 2147483647) * (max - min);
  };
}

let ids = 0;
export const resetIds = () => (ids = 0);
/** Clip a drawing to a shape. */
export const inside = (shape: string, body: string) => {
  const id = `k${ids++}`;
  return `<clipPath id="${id}">${shape}</clipPath><g clip-path="url(#${id})">${body}</g>`;
};
export const fade = (top: string, bottom: string, x = 0, y = 0, w = W, h = H) => {
  const id = `g${ids++}`;
  return `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${id})"/>`;
};
export const glow = (x: number, y: number, rad: number, col: string, o = 0.8) => {
  const id = `g${ids++}`;
  return `<radialGradient id="${id}"><stop offset="0" stop-color="${col}" stop-opacity="${n2(o)}"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></radialGradient><circle cx="${x}" cy="${y}" r="${rad}" fill="url(#${id})"/>`;
};

// ---------- sky, land, water ----------
export const star = (x: number, y: number, s: number, f = '#ffe9a8', turn = 0) =>
  at(x, y, s, p('M0-10Q1.8-1.8 10 0Q1.8 1.8 0 10Q-1.8 1.8-10 0Q-1.8-1.8 0-10Z', f), turn);
export const star5 = (x: number, y: number, s: number, f = '#ffd95a', turn = 0) =>
  at(x, y, s, p(`M${many(10, (i) => { const a = (i * Math.PI) / 5 - Math.PI / 2; const q = i % 2 ? 4.8 : 10; return `${n(Math.cos(a) * q)} ${n(Math.sin(a) * q)} `; })}Z`, f), turn);
export const stars = (count: number, seed: number, maxY = 400, f = '#fff4cf') => {
  if (!count) return '';
  const d = dice(seed);
  return many(count, (i) => (i % 5 === 0 ? star(d(15, 385), d(15, maxY), d(0.5, 1.1), f) : c(d(8, 392), d(8, maxY), d(0.8, 2.2), f, d(0.4, 1)))) + `<g>${many(count * 3, () => c(d(0, W), d(0, maxY), d(0.4, 1), f, 0.55))}</g>`;
};
export const moon = (x: number, y: number, rad: number, f = '#fff1c4', craters = true) => {
  const d = dice(Math.round(x * 3 + y + rad));
  return at(x, y, 1, c(0, 0, rad, f) + (craters ? inside(`<circle r="${rad}"/>`, many(16, () => { const q = d(0.05, 0.2) * rad; const cx = d(-0.85, 0.85) * rad; const cy = d(-0.85, 0.85) * rad; return c(cx, cy, q, '#5a4a3a', 0.13) + c(cx + q * 0.2, cy + q * 0.2, q * 0.75, '#fff', 0.16); }) + c(rad * 0.55, rad * 0.4, rad * 1.05, 'none')) : ''));
};
export const crescent = (x: number, y: number, rad: number, f = '#fff1c4', turn = -25) =>
  at(x, y, rad / 10, p('M3-9.5A10 10 0 1 0 3 9.5A8 8 0 1 1 3-9.5Z', f), turn);
export const sun = (x: number, y: number, rad: number, f = '#ffd34e', rays = 12) =>
  glow(x, y, rad * 2.6, f, 0.4) + at(x, y, 1, many(rays, (i) => at(0, 0, 1, p(`M${-rad * 0.11} ${-rad * 1.2}L0 ${-rad * (i % 2 ? 1.5 : 1.75)}L${rad * 0.11} ${-rad * 1.2}Z`, f), Math.round((i * 360) / rays))) + c(0, 0, rad, f) + many(20, (i) => at(0, 0, 1, l(`M0 ${-rad * 0.88}V${-rad * 0.7}`, '#c8702a', rad * 0.035, 0.45), i * 18)) + c(0, 0, rad * 0.62, '#fff', 0.16) + c(0, 0, rad * 0.36, '#fff', 0.16));
export const cloud = (x: number, y: number, s: number, f = '#fff', o = 1) =>
  at(x, y, s, `<g opacity="${n2(o)}">${e(0, 0, 60, 18, f)}${c(-22, -14, 22, f)}${c(8, -22, 28, f)}${c(34, -8, 18, f)}${c(-42, -4, 13, f)}${l('M-34-10a13 13 0 0 1 20-10M-6-24a16 16 0 0 1 26-10M24-10a11 11 0 0 1 19-3M-20 4q16 8 34 1M-46 2q8 6 16 4', '#39456f', 1.8, 0.2)}${l('M-30-22a14 14 0 0 1 14-9M-4-38a18 18 0 0 1 16-8', '#fff', 2.4, 0.5)}</g>`);
const isGreen = (f: string) => { const v = [1, 3, 5].map((i) => parseInt(f.slice(i, i + 2), 16)); return v[1] > v[0] && v[1] > v[2]; };
export const hill = (y: number, bump: number, f: string, seed = 1, plain = false) => {
  const d = dice(seed);
  const ys = [y + d(-bump, bump)];
  const cs: number[] = [];
  let path = `M-10 ${H + 10}L-10 ${n(ys[0])}`;
  for (let x = -10; x < W; x += 105) { cs.push(y + d(-bump * 1.8, bump)); ys.push(y + d(-bump, bump)); path += `Q${x + 52} ${n(cs.at(-1)!)} ${x + 105} ${n(ys.at(-1)!)}`; }
  const top = (x: number) => { const i = Math.min(cs.length - 1, Math.floor((x + 10) / 105)); const t = (x + 10 - i * 105) / 105; return (1 - t) ** 2 * ys[i] + 2 * t * (1 - t) * cs[i] + t * t * ys[i + 1]; };
  return p(`${path}L${W + 20} ${H + 10}Z`, f) + (plain ? '' : ground(top, seed, isGreen(f)));
};
/** Tufts, pebbles and small flowers on open ground; they grow larger towards the front. */
const ground = (top: (x: number) => number, seed: number, green: boolean) => {
  const d = dice(seed + 500);
  return `<g>${many(green ? 120 : 70, (i) => {
    const x = d(0, W); const y0 = top(x); const t = d() ** 1.4; const y = y0 + t * (H - y0); const k = 0.5 + ((y - 250) / 350) * 0.9;
    if (green && i % 6 === 0) return l(`M${n(x)} ${n(y)}v${n(-7 * k)}`, '#1f4a34', 1.2, 0.6) + c(x, y - 8 * k, 2.6 * k, ['#fff', '#ffe08a', '#ff9ab5', '#c9a6ff'][i % 4], 0.95) + c(x, y - 8 * k, 0.9 * k, '#c8702a');
    if (!green || i % 6 === 1) return e(x, y, d(2, 6) * k, d(1, 2.2) * k, i % 2 ? '#000' : '#fff', 0.14) + (green ? '' : l(`M${n(x)} ${n(y + 5)}q${n(9 * k)} -3 ${n(20 * k)} 0`, i % 2 ? '#000' : '#fff', 1.1, 0.12));
    return l(`M${n(x)} ${n(y)}q-1 ${n(-6 * k)} ${n(-4 * k)} ${n(-9 * k)}M${n(x)} ${n(y)}v${n(-12 * k)}M${n(x)} ${n(y)}q1 ${n(-6 * k)} ${n(5 * k)} ${n(-8 * k)}`, i % 2 ? '#12402c' : '#e9ffc0', 1.4, i % 2 ? 0.32 : 0.34);
  })}</g>`;
};
export const dome = (x: number, y: number, rx: number, ry: number, f: string) => p(`M${x - rx} ${H + 10}L${x - rx} ${y + ry}Q${x - rx} ${y} ${x} ${y}Q${x + rx} ${y} ${x + rx} ${y + ry}L${x + rx} ${H + 10}Z`, f);
export const mountain = (x: number, y: number, w: number, h: number, f: string, snow = '#fff') => {
  const d = dice(Math.round(x + w + h));
  return p(`M${x - w / 2} ${y}L${n(x - w * 0.3)} ${n(y - h * 0.46)}L${n(x - w * 0.24)} ${n(y - h * 0.5)}L${x} ${y - h}L${n(x + w * 0.2)} ${n(y - h * 0.56)}L${n(x + w * 0.27)} ${n(y - h * 0.5)}L${x + w / 2} ${y}Z`, f) +
    `<g>${p(`M${x} ${y - h}L${n(x + w * 0.2)} ${n(y - h * 0.56)}L${n(x + w * 0.27)} ${n(y - h * 0.5)}L${x + w / 2} ${y}H${n(x + w * 0.1)}L${n(x + w * 0.16)} ${n(y - h * 0.3)}L${n(x - w * 0.02)} ${n(y - h * 0.5)}L${n(x + w * 0.05)} ${n(y - h * 0.72)}Z`, '#1c1840', 0.16)}` +
    (snow ? p(`M${x} ${y - h}L${n(x + w * 0.13)} ${n(y - h * 0.72)}L${n(x + w * 0.05)} ${n(y - h * 0.79)}L${x} ${n(y - h * 0.66)}L${n(x - w * 0.06)} ${n(y - h * 0.79)}L${n(x - w * 0.13)} ${n(y - h * 0.74)}Z`, snow) : '') +
    many(10, () => { const t = d(0.1, 0.8); const q = d(-0.42, 0.42) * t; return l(`M${n(x + w * q)} ${n(y - h * (1 - t))}l${n(d(-8, 8))} ${n(h * 0.09)}l${n(d(-6, 6))} ${n(h * 0.07)}`, '#1c1840', 1.5, 0.2); }) +
    many(12, (i) => { const px = x + w * (-0.44 + i * 0.08) + d(-4, 4); const k = d(5, 11); return p(`M${n(px - k * 0.5)} ${y}l${n(k * 0.5)} ${n(-k * 2)}l${n(k * 0.5)} ${n(k * 2)}Z`, '#16283a', 0.32); }) + '</g>';
};
export const waves = (y: number, f: string, size = 12, shift = 0) => {
  let crest = `M${-60 + shift} ${y}`;
  for (let x = -60 + shift; x < W + 60; x += 50) crest += `q12.5 ${-size} 25 0t25 0`;
  const d = dice(Math.round(y + shift));
  return p(`${crest}L${W + 80} ${H + 10}H${-60 + shift}Z`, f) + `<g>${l(crest, '#fff', 2.2, 0.45)}${many(26, () => { const gy = y + 8 + d() * Math.min(80, H - y); const q = d(8, 26); return l(`M${n(d(-5, 395))} ${n(gy)}q${n(q / 2)} -4 ${n(q)} 0`, d() > 0.4 ? '#fff' : '#06223a', 1.5, 0.24); })}</g>`;
};
export const rain = (count: number, seed: number, f = '#bfe4ff', y0 = 0, y1 = 560, x0 = 0, x1 = 400) => {
  const d = dice(seed);
  return `<g>${many(count * 2, (i) => { const x = d(x0, x1); const y = d(y0, y1); return l(`M${n(x)} ${n(y)}l-4 ${i % 2 ? 15 : 9}`, f, i % 2 ? 2.2 : 1.2, i % 2 ? 0.6 : 0.4); })}</g>`;
};
// ---------- people ----------
/** Feet at 0,0; about 100 tall. */
export const person = (coat = '#e4572e', o: { hair?: string; skin?: string; arms?: 'down' | 'up' | 'reach' | 'hold'; hat?: string; legs?: string; dress?: boolean } = {}) => {
  const { hair = '#3b2430', skin = '#f3c9a5', arms = 'down', hat, legs = '#2c2a4a', dress } = o;
  const arm = { down: 'M-12-58L-19-32M12-58L19-32', up: 'M-12-58L-24-86M12-58L24-86', reach: 'M-10-58L-16-34M10-58L34-66', hold: 'M-11-58L-2-42M11-58L20-46' }[arms];
  return l('M-6-28L-7-3M6-28L7-3', legs, 8) + l('M-7-2h-4M7-2h4', legs, 6) + l(arm, coat, 8) +
    p(dress ? 'M-10-66Q0-72 10-66L22-20Q0-14-22-20Z' : 'M-12-66Q0-72 12-66L15-24Q0-20-15-24Z', coat) +
    c(0, -80, 13, skin) + p('M-14-78Q-16-96 0-96Q16-96 14-78Q8-88 0-87Q-8-88-14-78Z', hair) +
    c(-4.6, -78, 1.5, '#2a1c28') + c(4.6, -78, 1.5, '#2a1c28') + c(-7.5, -74, 2.4, '#e4705a', 0.4) + c(7.5, -74, 2.4, '#e4705a', 0.4) + l('M-1.8-71.8h3.6', '#7a3a34', 1.2, 0.8) +
    l('M-9-66Q0-60 9-66', '#fff', 4, 0.55) + l('M6-63l4 13', '#fff', 4, 0.45) + (dress ? l('M-14-34q14 6 28 0M-18-26q18 7 36 0', '#fff', 1.8, 0.45) : c(0, -52, 1.5, '#fff', 0.8) + c(0, -44, 1.5, '#fff', 0.8) + c(0, -36, 1.5, '#fff', 0.8) + l('M5-38h6v6h-6', '#000', 1.2, 0.3)) + l('M-8-91q5-4 11-3', '#fff', 1.6, 0.3) +
    (hat ? l('M-11-94h22', '#000', 3, 0.3) + e(0, -89, 21, 4.5, hat) + p('M-12-90L-10-108Q0-112 10-108L12-90Z', hat) : '');
};
/** Sitting sideways, seat at 0,0. */
export const sitter = (coat = '#e4572e', hair = '#3b2430', skin = '#f3c9a5') =>
  l('M-2-6L22-6L24 20', '#2c2a4a', 9) + l('M24 20h6', '#2c2a4a', 6) + p('M-14 0Q-14-42-2-46Q12-44 12-18L10 0Z', coat) + l('M2-34L18-18', coat, 7) + c(0, -58, 12, skin) + p('M-13-54Q-16-73 0-73Q13-73 13-62Q4-66-1-62Q-6-56-13-54Z', hair) + c(6, -58, 1.5, '#2a1c28') + c(7, -53, 2.2, '#e4705a', 0.4) + l('M-7-46Q0-41 8-45M-5-44l-6 14', '#fff', 4, 0.5) + l('M-9-20q8 4 16 0', '#000', 1.4, 0.25);

// ---------- buildings and doors ----------
export const house = (f = '#f4d9b0', roof = '#c8553d', lit = '#ffd95a') =>
  r(-30, -48, 60, 48, f) + many(9, (i) => r(-28 + ((i * 23) % 52), -44 + ((i * 11) % 40), 6, 2.4, '#000', 0, 0.1)) + r(14, -92, 10, 22, roof) + r(12, -94, 14, 4, '#000', 0, 0.25) + l('M19-98q-6-7 1-13t0-13', '#fff', 3, 0.5) + p('M-40-46L0-86L40-46Z', roof) + l('M-33-49H33M-26-56H26M-19-63H19M-12-70H12', '#000', 1.3, 0.22) + l('M-28-49v-4M-14-49v-4M0-49v-4M14-49v-4M28-49v-4M-20-56v-4M-7-56v-4M7-56v-4M20-56v-4', '#000', 1.3, 0.22) +
  r(-8, -26, 16, 26, roof) + l('M-3-24v24M3-24v24', '#000', 1, 0.25) + c(5, -12, 1.4, '#ffd95a') + [-24, 12].map((x) => r(x - 1.5, -39.5, 15, 15, '#fff', 1, 0.7) + r(x, -38, 12, 12, lit, 1) + l(`M${x + 6}-38v12M${x}-32h12`, '#7a4b2e', 1.3) + r(x - 2, -25, 16, 4, '#8a5a34', 1) + c(x + 1, -26, 2, '#e4405a') + c(x + 6, -27, 2, '#ff9ab5') + c(x + 11, -26, 2, '#e4405a')).join('') + c(0, -60, 6, lit) + l('M0-66v12M-6-60h12', '#7a4b2e', 1.2) + r(-12, -2, 24, 3, '#000', 1, 0.2);
export const tower = (h: number, w: number, f: string, lit = '#ffd95a', seed = 1) => {
  const d = dice(seed);
  let s = r(-w / 2, -h, w, h, f) + r(w / 2 - w * 0.18, -h, w * 0.18, h, '#000', 0, 0.13) + r(-w / 2 - 2, -h - 3, w + 4, 6, '#000', 1, 0.25);
  s += seed % 3 === 0 ? l(`M${n(-w * 0.2)} ${-h}v-22m-6 7h12m-9 6h6`, f, 2) : seed % 3 === 1 ? r(w * 0.05, -h - 16, w * 0.3, 13, f, 2) + p(`M${n(w * 0.02)} ${-h - 16}l${n(w * 0.18)} -8l${n(w * 0.18)} 8Z`, f) : p(`M${-w / 2} ${-h}L0 ${n(-h - w * 0.35)}L${w / 2} ${-h}Z`, f);
  for (let y = -h + 12; y < -14; y += 18) for (let x = -w / 2 + 7; x < w / 2 - 10; x += 14) {
    const v = d();
    s += v > 0.35 ? r(x, y, 7, 9, lit, 1, 0.92) + l(`M${n(x + 3.5)} ${n(y)}v9`, '#000', 0.8, 0.35) + (v > 0.86 ? c(x + 3.5, y + 5, 1.9, '#2a1c28') + r(x + 1.4, y + 6.4, 4.2, 2.6, '#2a1c28') : v > 0.78 ? r(x, y, 3, 9, '#e4405a', 0, 0.55) : '') : r(x, y, 7, 9, '#000', 1, 0.2);
  }
  return s + l(`M${-w / 2} ${n(-h * 0.45)}h${w}`, '#000', 1.2, 0.18);
};
export const castle = (f = '#6d5a9c', roof = '#e4572e') =>
  r(-50, -60, 100, 60, f) + many(5, (i) => r(-48 + i * 20.5, -67, 12, 8, f)) + many(3, (i) => { const h = i === 1 ? 120 : 90; return at(-50 + i * 50, 0, 1, r(-14, -h, 28, h, f) + many(7, (k) => r(-12 + ((k * 13) % 18), -h + 10 + k * 11, 7, 3, '#000', 0, 0.14)) + p(`M-19 ${-h}L0 ${-h - (i === 1 ? 45 : 40)}L19 ${-h}Z`, roof) + l(`M-13 ${-h - 9}H13M-8 ${-h - 20}H8M0 ${-h - 40}v-16`, '#000', 1.4, 0.3) + p(`M0 ${-h - 57}l15 5l-15 5Z`, '#ffd95a') + r(-4, -h + 20, 8, 14, '#ffd95a', 4) + r(-3, -h + 46, 6, 10, '#ffd95a', 3, 0.7)); }) + p('M-12 0V-20A12 12 0 0 1 12-20V0Z', '#2c1c3f') + l('M-6 0V-30M0 0V-32M6 0V-30M-12-10H12M-12-20H12', '#000', 1.4, 0.5);
export const door = (f = '#c8553d', frame = '#f4d9b0') =>
  p('M-34 0V-80A34 34 0 0 1 34-80V0Z', frame) + p('M-26 0V-80A26 26 0 0 1 26-80V0Z', f) + r(-16, -66, 32, 24, '#000', 3, 0.14) + r(-16, -34, 32, 24, '#000', 3, 0.14) + c(18, -44, 3.5, '#ffd95a');
export const openDoor = (light = '#fff3bf', leaf = '#c8553d', frame = '#f4d9b0') =>
  p('M-34 0V-80A34 34 0 0 1 34-80V0Z', frame) + p('M-26 0V-80A26 26 0 0 1 26-80V0Z', light) + p('M-26 0V-80Q-26-98-10-106L-52-92Q-56-88-56-78V12Z', leaf) + c(-50, -40, 3.5, '#ffd95a');
export const ladder = (h: number, f = '#d9a066', w = 26) =>
  l(`M${-w / 2} 0V${-h}M${w / 2} 0V${-h}`, f, 5) + many(Math.floor((h - 8) / 20), (i) => l(`M${-w / 2} ${-14 - i * 20}H${w / 2}`, f, 4));
export const lighthouse = (a = '#f7f3e8', b = '#d94f4f') =>
  p('M-22 0L-14-120H14L22 0Z', a) + p('M-20-26L-18-52H18L20-26Z', b) + p('M-16-78L-15-102H15L16-78Z', b) + r(-20, -126, 40, 7, '#33304f', 2) + r(-11, -146, 22, 20, '#ffe48a') + p('M-16-146L0-164L16-146Z', '#33304f');
export const lampPost = (f = '#2c2a4a') => l('M0 0V-130', f, 6) + r(-10, -4, 20, 6, f, 2) + p('M-12-130L-8-158H8L12-130Z', '#ffe48a') + p('M-14-158L0-170L14-158Z', f);

// ---------- plants ----------
export const tree = (f = '#3f8f5f', trunk = '#6b4530') => {
  const d = dice(f.charCodeAt(2) + f.charCodeAt(4));
  return p('M-7 0L-5-60H5L7 0Z', trunk) + p('M-7-4Q-10 2-18 3H-4ZM7-4Q10 2 18 3H4Z', trunk) + l('M-2-4v-40M3-10v-30M0-50L-14-72M0-46L16-70', '#000', 1.4, 0.25) + c(0, -92, 34, f) + c(-24, -72, 24, f) + c(24, -72, 24, f) + c(-17, -100, 20, f) + c(20, -98, 19, f) +
    many(64, (i) => { const a = d(0, 6.28); const q = Math.sqrt(d()); const x = Math.cos(a) * q * 41; const y = -84 + Math.sin(a) * q * 34; return at(x, y, 1, e(0, 0, 4.4, 2.3, i % 3 ? (i % 3 === 1 ? '#fff' : '#0c2c1e') : '#ffe08a', i % 3 ? 0.22 : 0.3), Math.round(d(0, 180))); });
};
export const pine = (f = '#1f5a4a') => `<g>${r(-5, -16, 10, 16, '#5a3a2a') + p('M-32-14L0-62L32-14Q0-6-32-14Z', f) + p('M-26-42L0-90L26-42Q0-34-26-42Z', f) + p('M-19-70L0-114L19-70Q0-63-19-70Z', f) + l('M-22-17l5-6M-10-13l4-8M4-12l4-8M17-15l3-6M-17-45l5-7M-4-40l4-8M10-42l3-8M-10-72l4-8M4-69l3-8', '#fff', 1.7, 0.28) + l('M-15-22l4-5M0-24l3-7M12-24l3-6M-9-52l3-6M4-54l3-6M-3-84l3-7', '#000', 1.7, 0.25)}</g>`;
export const bareTree = (f = '#4a2f3a') => p('M-10 0L-6-70L6-70L10 0Z', f) + p('M-9-5Q-14 2-26 4H-4ZM9-5Q14 2 26 4H4Z', f) + l('M0-60L-4-110M-2-72L-42-108M-24-92L-28-122M0-66L40-104M22-86L30-120M-3-96L-18-132M-3-104L14-136M-42-108L-62-112M40-104L60-106', f, 6) +
  l('M-28-122l-8-12M-28-114l8-14M30-120l10-10M30-112l-8-16M-18-132l-8-8M-18-128l6-14M14-136l10-8M14-130l-4-16M-62-112l-10-8M-54-111l-6 10M60-106l10-8M52-105l6 10M-34-102l-14 4M34-98l16 2', f, 2.4) + l('M-3-6v-24M3-14v-30M-1-44v-14', '#000', 1.5, 0.3) + e(1, -40, 2.6, 4.5, '#000', 0.4);
export const flower = (f = '#ff7aa2', h = 60, mid = '#ffd95a') =>
  l(`M0 0Q4 ${-h / 2} 0 ${-h}`, '#3f8f5f', 4) + p(`M1 ${-h * 0.35}q16-14 22-2q-10 10-22 2Z`, '#3f8f5f') + many(6, (i) => at(0, -h, 1, e(0, -11, 6.5, 10, f), i * 60)) + c(0, -h, 6.5, mid);
export const tulip = (f = '#e4572e', h = 50) => l(`M0 0V${-h}`, '#3f8f5f', 4) + p('M0 0Q-18-8-16-30Q-2-18 0 0Z', '#3f8f5f') + p(`M-12 ${-h - 22}Q-6 ${-h - 12} 0 ${-h - 24}Q6 ${-h - 12} 12 ${-h - 22}Q14 ${-h + 2} 0 ${-h + 2}Q-14 ${-h + 2}-12 ${-h - 22}Z`, f);
export const mushroom = (f = '#e4572e', stem = '#f7ead2') => p('M-10 0Q-6-26-9-40H9Q6-26 10 0Z', stem) + p('M-40-36Q-36-80 0-80Q36-80 40-36Q0-26-40-36Z', f) + c(-16, -56, 6, '#fff', 0.9) + c(8, -64, 7, '#fff', 0.9) + c(24, -48, 5, '#fff', 0.9);
export const cactus = (f = '#3f8f5f') => l('M0-8V-84', f, 24) + l('M-6-34H-30V-58M6-44H30V-70', f, 13) + l('M-5-20V-80M5-20V-80', '#000', 1.5, 0.18);
export const leaf = (f = '#5fae6e') => p('M0 0Q-18-20 0-44Q18-20 0 0Z', f) + l('M0 0V-34', '#000', 1.5, 0.2);

// ---------- animals ----------
const eye = (x: number, y: number, s = 3) => c(x, y, s, '#1c1830') + c(x + s * 0.3, y - s * 0.35, s * 0.35, '#fff');
/** Facing left, centred. */
export const whale = (f = '#3d6fa8', belly = '#cfe6f5') =>
  p('M-90 6Q-92-44-30-46Q40-48 70-8Q82-14 84-40Q96-34 100-22Q112-32 124-28Q118-4 92 4Q70 40 0 42Q-84 44-90 6Z', f) + p('M-88 12Q-40 30 24 22Q0 42-30 42Q-82 42-88 12Z', belly) + eye(-58, -6, 4) + p('M-20 20Q-10 50 14 52Q14 30 4 18Z', f) + l('M-20 20Q-12 38 2 46', '#000', 2, 0.15);
export const fish = (f = '#ff9f1c', fin = '#ffd95a') => p('M22 0L44-16Q38 0 44 16Z', fin) + e(0, 0, 28, 16, f) + p('M-2-14Q10-28 18-10Z', fin) + eye(-14, -3, 3) + l('M-4-10Q4 0-4 10', '#fff', 2.5, 0.5);
export const jelly = (f = '#ff9ad5') => l('M-22 4q-8 22 2 40t-2 36M-8 6q8 24-2 44t4 40M8 6q-8 24 2 44t-4 40M22 4q8 22-2 40t2 36', f, 4, 0.7) + p('M-36 6Q-38-42 0-42Q38-42 36 6Q27-4 18 6Q9-4 0 6Q-9-4-18 6Q-27-4-36 6Z', f) + e(-12, -22, 8, 11, '#fff', 0.35);
export const octopus = (f = '#c0527e') => l('M-24 0Q-60 6-62 34M-14 8Q-34 30-24 50M0 10Q0 34 8 52M14 8Q34 26 34 48M24 0Q58 4 64 30', f, 13) + e(0, -26, 34, 40, f) + eye(-11, -16, 5) + eye(11, -16, 5) + l('M-7-3Q0 3 7-3', '#1c1830', 2.5) + c(-14, -46, 5, '#fff', 0.25);
export const turtle = (shell = '#4f8a5b', skin = '#a3c78a') => e(-60, -8, 17, 12, skin) + eye(-66, -11, 3) + l('M-34 6L-42 22M34 6L44 22', skin, 14) + p('M56 2L74 8L54 12Z', skin) + p('M-52 8Q-50-46 2-46Q54-46 56 8Z', shell) + l('M-28-34L-16 8M2-46V8M32-36L20 8M-46-14H50', '#000', 2.5, 0.18);
export const bird = (f = '#4d96ff', wing = '#2b63c7') => p('M-24-2Q-18-20 0-16Q22-12 40-24Q32 12 0 12Q-22 12-24-2Z', f) + p('M-24-6L-38-2L-23 3Z', '#ff9f1c') + p('M-4-6Q14-8 20 2Q4 12-4-6Z', wing) + eye(-14, -6, 2.6);
export const gull = (f = '#33304f', w = 3.5) => l('M-14-5Q-6-10 0 0Q6-10 14-5', f, w);
export const owl = (f = '#8a5a44', belly = '#e9cda5') => p('M-30-70L-26-92L-10-80H10L26-92L30-70Q38 0 0 0Q-38 0-30-70Z', f) + e(0, -28, 18, 24, belly) + c(-13, -62, 14, '#fff') + c(13, -62, 14, '#fff') + p('M-5-54H5L0-44Z', '#ff9f1c') + l('M-10 0v5M10 0v5', '#ff9f1c', 5);
export const owlEyes = eye(-13, -62, 7) + eye(13, -62, 7);
/** Sitting, facing the viewer. */
export const cat = (f = '#33304f', inner = '#ff9ad5', iris = '#ffd95a') => l('M20-8Q46-8 42-36', f, 9) + p('M-22 0Q-28-46 0-50Q28-46 22 0Z', f) + p('M-22-60L-22-88L-8-78H8L22-88L22-60Q22-42 0-42Q-22-42-22-60Z', f) + p('M-18-72L-18-81L-11-75ZM18-72L18-81L11-75Z', inner) + e(-9, -62, 4.5, 5.5, iris) + e(9, -62, 4.5, 5.5, iris) + e(-9, -62, 1.5, 5, '#1c1830') + e(9, -62, 1.5, 5, '#1c1830') + p('M-3-54H3L0-51Z', inner);
export const sleepingCat = (f = '#ff9f5a', stripe = '#d9732f') => p('M-88 0Q-96-56-24-60Q60-66 80-26Q92 0 60 0Z', f) + l('M70-6Q20 10-40-2', stripe, 14) + p('M-92-6Q-96-34-80-40L-78-56L-62-44Q-50-46-42-42L-28-52L-28-32Q-22-4-58-2Q-88 0-92-6Z', f) + l('M-78-22q6 6 12 0M-52-22q6 6 12 0', '#4a2418', 3) + p('M-62-14h6l-3 4Z', '#ff7aa2') + l('M-4-58Q2-44-4-34M18-58Q24-44 18-34M40-52Q46-42 40-32', stripe, 6);
export const fox = (f = '#e8703a', tip = '#fff3e0') => p('M18-8Q58-4 58-44Q74-14 50 2Q34 10 16 0Z', f) + p('M58-44Q68-28 60-14Q52-22 50-30Z', tip) + p('M-20 0Q-24-46 0-50Q24-46 20 0Z', f) + p('M-8-2Q-10-34 0-40Q10-34 8-2Z', tip) + p('M-24-66L-26-94L-8-80H8L26-94L24-66L0-42Z', f) + p('M-24-66L-6-62L0-42ZM24-66L6-62L0-42Z', tip) + eye(-9, -66, 2.8) + eye(9, -66, 2.8) + c(0, -44, 3.6, '#1c1830');
export const rabbit = (f = '#f7f3e8', inner = '#ffb3c7') => p('M-20 0Q-24-40 0-44Q24-40 20 0Z', f) + e(-9, -90, 7, 24, f) + e(9, -90, 7, 24, f) + e(-9, -88, 3, 17, inner) + e(9, -88, 3, 17, inner) + c(0, -56, 19, f) + eye(-7, -58, 2.8) + eye(7, -58, 2.8) + p('M-3-51H3L0-47Z', inner) + c(20, -10, 8, f);
/** Facing left, feet at 0. */
export const elephant = (f = '#8d99b8', ear = '#75819f') => r(-34, -34, 17, 34, f, 5) + r(-8, -34, 17, 34, f, 5) + r(24, -34, 17, 34, f, 5) + p('M-40-40Q-40-86 6-88Q52-86 50-28Q20-20-34-26Z', f) + c(-42, -70, 25, f) + l('M-60-66Q-80-50-74-22Q-72-12-82-12', f, 13) + p('M-38-90Q-10-94-14-60Q-22-44-38-54Z', ear) + eye(-54, -74, 2.8) + l('M50-56Q62-44 58-28', f, 4);
export const giraffeHead = (f = '#f2b950', spot = '#b5702e') => p('M-14 0L-10-190H14L26 0Z', f) + many(9, (i) => e((i % 2 ? 9 : -3), -20 - i * 19, 6, 7, spot)) + p('M18-196Q24-222-4-222L-46-204Q-54-190-40-186L-6-182Z', f) + l('M-4-222V-238M10-220V-236', f, 5) + c(-4, -240, 4.5, spot) + c(10, -238, 4.5, spot) + p('M16-212L38-218L22-202Z', f) + eye(-10, -206, 3.4) + c(-42, -196, 2, spot);
export const deer = (f = '#b5703f', horn = '#6b4530') => l('M-22-34L-24 0M-12-34L-12 0M16-34L16 0M26-34L28 0', f, 6) + p('M-28-56Q0-64 30-54Q36-34 26-30H-22Q-32-40-28-56Z', f) + p('M-30-34L-44-86L-28-92L-14-54Z', f) + p('M-28-94Q-36-106-50-98L-64-84Q-60-78-46-80L-30-82Z', f) + eye(-44, -91, 2.4) + l('M-36-100L-42-124M-39-112L-54-120M-30-98L-22-124M-26-111L-12-118', horn, 4) + c(-63, -84, 3, '#1c1830') + p('M30-54L40-50L30-44Z', '#fff');
export const snail = (shell = '#c97bb0', skin = '#e8c07a') => p('M-66 0Q-70-14-56-16Q-54-44-44-46Q-34-44-36-18Q20-14 66 0Z', skin) + l('M-50-44L-56-60M-42-45L-40-62', skin, 3.5) + c(-56, -62, 3, '#1c1830') + c(-40, -64, 3, '#1c1830') + (shell ? c(8, -38, 34, shell) + l('M8-38q8-2 7 7q-3 12-17 8q-15-8-9-24q9-17 27-11q18 10 13 32', '#000', 4, 0.22) : '');
export const butterfly = (f = '#ff9ad5', g = '#ffd95a') => p('M0 0Q-26-30-30-8Q-28 6 0 0Q26-30 30-8Q28 6 0 0Z', f) + p('M0 0Q-22 4-18 18Q-8 24 0 0Q22 4 18 18Q8 24 0 0Z', g) + l('M0-7V10M0-7L-6-15M0-7L6-15', '#1c1830', 2.5);
export const dino = (f = '#5fae8b', belly = '#d7efc4') => p('M40-4Q86-2 104-30Q78-22 56-44Z', f) + l('M-2-20V-4M34-20V-4', f, 19) + p('M-22-20Q-30-70 0-84L-6-128Q-46-124-50-140Q-48-160-14-162Q18-160 20-130L26-86Q70-70 58-20Q20-8-22-20Z', f) + p('M-18-26Q-22-62 2-72Q12-40 4-16Z', belly) + l('M-10-78L-30-70', f, 8) + eye(-14, -144, 3.6) + many(5, (i) => p('M0 0L14-6L6 10Z', '#ff9f5a').replace('<path', `<path transform="translate(${18 + i * 9} ${-134 + i * 22})"`));
export const penguin = () => p('M-22 0Q-32-66 0-74Q32-66 22 0Z', '#2c2a4a') + p('M-14-2Q-20-44 0-54Q20-44 14-2Z', '#fff') + eye(-7, -56, 2.6) + eye(7, -56, 2.6) + p('M-5-50H5L0-42Z', '#ff9f1c') + l('M-22-44L-32-20M22-44L32-20', '#2c2a4a', 7) + l('M-12 0h8M4 0h8', '#ff9f1c', 6);
export const bear = (f = '#f4f1ea', nose = '#33304f') => p('M-34 0Q-44-60 0-66Q44-60 34 0Z', f) + c(-17, -100, 9, f) + c(17, -100, 9, f) + c(0, -80, 26, f) + e(0, -72, 11, 8, '#000', 0.08) + eye(-9, -84, 3) + eye(9, -84, 3) + e(0, -75, 5, 3.5, nose);
export const dog = (f = '#c98b52') => l('M-14-20V0M-6-20V0M14-20V0M20-20V0', f, 6) + p('M-20-38Q0-44 24-36Q26-18 18-16H-16Z', f) + l('M24-34Q36-40 34-52', f, 5) + c(-24, -46, 13, f) + e(-36, -42, 8, 5.5, f) + p('M-18-58Q-6-56-10-38Q-18-40-20-50Z', '#7a4b28') + eye(-28, -49, 2.2) + c(-43, -44, 2.6, '#1c1830');
export const bee = () => e(-3, -15, 8, 13, '#fff', 0.8) + e(9, -13, 7, 11, '#fff', 0.8) + e(0, 0, 18, 12, '#ffd34e') + l('M-4-10V10M5-10V10', '#33304f', 5) + eye(-12, -2, 2.2);
export const ghost = (f = '#f4f1ff') => p('M-34 0V-56Q-34-96 0-96Q34-96 34-56V0L22-10L11 0L0-10L-11 0L-22-10Z', f) + e(-11, -60, 5, 8, '#33304f') + e(11, -60, 5, 8, '#33304f') + e(0, -40, 5, 6, '#33304f') + c(-21, -46, 5, '#ff9ad5', 0.6) + c(21, -46, 5, '#ff9ad5', 0.6);
export const robot = (f = '#9fb4c7', a = '#e4572e') => r(-16, -14, 11, 14, '#5e6f85') + r(5, -14, 11, 14, '#5e6f85') + r(-26, -64, 52, 50, f, 8) + r(-20, -102, 40, 32, f, 7) + r(-5, -71, 10, 8, '#5e6f85') + l('M0-102V-116', '#5e6f85', 4) + c(0, -119, 5, a) + c(-9, -87, 5.5, '#fff') + c(9, -87, 5.5, '#fff') + c(-9, -87, 2.6, '#1c1830') + c(9, -87, 2.6, '#1c1830') + r(-13, -52, 26, 16, '#33304f', 3) + c(-6, -44, 3, a) + c(5, -44, 3, '#ffd95a');

// ---------- things ----------
export const key = (f = '#ffd34e') => `<path d="M0 0a20 20 0 1 1 .1 0ZM0-12a9 9 0 1 0-.1 0Z" fill="${f}" fill-rule="evenodd"/>` + r(-4, -2, 8, 62, f, 2) + r(2, 34, 16, 7, f, 2) + r(2, 48, 20, 7, f, 2);
export const clock = (rad = 40, f = '#fff7e0', rim = '#c8553d', hour = 300, minute = 60) =>
  c(0, 0, rad, rim) + c(0, 0, rad * 0.86, f) + many(12, (i) => at(0, 0, 1, r(-1.5, -rad * 0.78, 3, rad * (i % 3 ? 0.08 : 0.16), '#33304f'), i * 30)) + at(0, 0, 1, l(`M0 0V${-rad * 0.42}`, '#33304f', rad * 0.1), hour) + at(0, 0, 1, l(`M0 0V${-rad * 0.64}`, '#33304f', rad * 0.07), minute) + c(0, 0, rad * 0.08, rim);
export const hands = (rad: number, f: string, hour: number, minute: number) => at(0, 0, 1, l(`M0 0V${-rad * 0.45}`, f, rad * 0.08), hour) + at(0, 0, 1, l(`M0 0V${-rad * 0.7}`, f, rad * 0.055), minute) + c(0, 0, rad * 0.07, f);
export const umbrella = (f = '#e4572e', g = '#ffd95a') => l('M0-50V24Q0 34-9 34Q-16 34-16 27', '#5a3a2a', 4) + p('M-52-10Q-50-60 0-62Q50-60 52-10Q42-20 35-10Q26-20 17-10Q8-20 0-10Q-8-20-17-10Q-26-20-35-10Q-42-20-52-10Z', f) + p('M-17-10Q-16-46 0-62Q16-46 17-10Q8-20 0-10Q-8-20-17-10Z', g) + l('M0-62v-7', '#5a3a2a', 4);
export const airBalloon = (f = '#e4572e', g = '#ffd95a', basket = '#8a5a34') => l('M-22 40L-10 66M22 40L10 66', '#5a3a2a', 2) + p('M0-60Q52-58 50-8Q46 22 14 46H-14Q-46 22-50-8Q-52-58 0-60Z', f) + p('M0-60Q24-54 22-8Q18 24 6 46H-6Q-18 24-22-8Q-24-54 0-60Z', g) + r(-12, 64, 24, 18, basket, 4);
export const balloon = (f = '#e4572e', string = 80) => l(`M0 26q8 ${string / 3} 0 ${string / 2}t0 ${string / 2}`, '#fff', 1.8, 0.8) + e(0, 0, 21, 25, f) + p('M-5 28H5L0 22Z', f) + e(-7, -9, 4, 7, '#fff', 0.4);
export const kite = (f = '#e4572e', g = '#ffd95a') => p('M0-40L26-4L0 40Z', f) + p('M0-40L-26-4L0 40Z', g) + l('M0-40V40M-26-4H26', '#fff', 2, 0.7) + l('M0 40q10 12 0 24t0 24', '#fff', 2.5) + p('M-7 58L7 66V58L-7 66ZM-7 78L7 86V78L-7 86Z', f);
export const paperBoat = (f = '#fff', g = '#d5dcec') => p('M-46-20L46-20L28 6H-28Z', f) + p('M0-54L22-20H-22Z', g) + p('M0-54L0-20H-22Z', f);
export const sailboat = (hull = '#8a3b2a', sail = '#fff7e0', flag = '#e4572e') => l('M0-4V-86', '#5a3a2a', 4) + p('M4-82Q46-46 38-16H4Z', sail) + p('M-4-70Q-32-40-28-16H-4Z', flag) + p('M-46-8H46Q38 16 24 16H-24Q-38 16-46-8Z', hull);
export const book = (cover = '#8a3b52', page = '#fff7e0') => p('M-92 4Q-46-14 0 4Q46-14 92 4V-62Q46-80 0-62Q-46-80-92-62Z', cover) + p('M-84-4Q-42-20 0-2V-60Q-42-78-84-62Z', page) + p('M84-4Q42-20 0-2V-60Q42-78 84-62Z', page) + l('M0-60V-2', '#000', 2, 0.2) + many(4, (i) => l(`M-72 ${-52 + i * 11}Q-42 ${-62 + i * 11}-12 ${-50 + i * 11}M72 ${-52 + i * 11}Q42 ${-62 + i * 11} 12 ${-50 + i * 11}`, '#000', 2, 0.16));
export const letter = (f = '#fff7e0', seal = '#e4572e') => r(-40, -26, 80, 52, f, 4) + l('M-40-24L0 8L40-24', '#c9b48a', 3) + c(0, 8, 9, seal);
export const wing = (f = '#fff') => p('M0 0Q14-44 62-50Q58-36 50-32Q58-30 52-20Q44-16 40-16Q44-10 36-4Q22 4 0 0Z', f) + l('M10-6Q24-28 48-34M12-3Q26-16 42-18', '#9fb4c7', 2, 0.6);
export const candle = (f = '#fff1dc', h = 60) => r(-11, -h, 22, h, f, 4) + p(`M-11 ${-h + 4}h22v10q-5 8-8 0q-4 12-8 0q-3 6-6 0Z`, '#fff') + l(`M0 ${-h}v-8`, '#33304f', 3) + p(`M0 ${-h - 36}Q14 ${-h - 16} 0 ${-h - 6}Q-14 ${-h - 16} 0 ${-h - 36}Z`, '#ff9f1c') + p(`M0 ${-h - 24}Q7 ${-h - 13} 0 ${-h - 7}Q-7 ${-h - 13} 0 ${-h - 24}Z`, '#fff3a8');
export const lantern = (f = '#ff8a3c') => r(-10, -30, 20, 6, '#7a2e1e', 2) + p('M-20-24H20Q28 0 18 24H-18Q-28 0-20-24Z', f) + p('M-8-24H8Q11 0 7 24H-7Q-11 0-8-24Z', '#ffe08a') + r(-10, 24, 20, 5, '#7a2e1e', 2);
export const bulb = (glass = '#fff6c9') => c(0, -20, 62, glass, 0.45) + l('M-24 38Q-24 24-44 24', 'none', 0) + p('M-26 30H26L22 66H-22Z', glass, 0.45) + l('M-46 22Q-26 36-26 50M46 22Q26 36 26 50', '#fff', 3, 0.7) + r(-23, 60, 46, 12, '#8c93a8', 4) + r(-20, 74, 40, 11, '#6d748a', 4) + r(-12, 86, 24, 8, '#50566a', 4) + l('M-42-46Q-30-66-10-70', '#fff', 6, 0.7);
export const teacup = (f = '#fff7e0', band = '#4d96ff') => l('M58-44Q92-48 84-22Q76-4 44-10', f, 10) + e(0, 2, 78, 11, f) + p('M-64-60H64Q62 0 24 0H-24Q-62 0-64-60Z', f) + p('M-62-42H62L60-30H-60Z', band) + e(0, -60, 64, 13, '#e8d9b8');
export const teapot = (f = '#4d96ff', g = '#fff7e0') => l('M44-50Q80-56 72-24Q64-8 42-14', f, 9) + p('M-40-22L-78-54L-68-62L-36-46Z', f) + p('M-46-30Q-46-72 0-72Q46-72 46-30Q46 0 0 0Q-46 0-46-30Z', f) + e(0, -70, 24, 6, g) + c(0, -80, 7, g) + c(-14, -34, 6, g, 0.7) + c(4, -26, 6, g, 0.7) + c(20, -40, 6, g, 0.7);
export const chair = (f = '#a8643c') => l('M-18-34V0M18-34V0M-18-34V-84M18-84V-34', f, 6) + r(-23, -40, 46, 9, f, 3) + l('M-18-80H18M-18-64H18', f, 5);
export const table = (w = 120, f = '#8a5a34') => r(-w / 2, -50, w, 9, f, 3) + l(`M${-w / 2 + 12}-42V0M${w / 2 - 12}-42V0`, f, 7);
export const bed = (f = '#8a5a34', sheet = '#fff7e0', cover = '#e4572e') => r(-74, -58, 9, 64, f, 4) + r(66, -36, 9, 42, f, 4) + r(-70, -20, 140, 14, f) + r(-66, -34, 134, 17, sheet, 6) + p('M-22-40Q20-52 68-36V-14H-22Z', cover) + many(12, (i) => r(-18 + (i % 6) * 14, -33 + Math.floor(i / 6) * 10, 11, 8, ['#fff', '#ffd34e', '#000', '#ff9ab5'][(i * 5) % 4], 1, 0.3)) + e(-46, -38, 18, 9, '#fff') + l('M-56-40q10 5 20 0M-65-55v-8M71-36v-8', '#000', 2, 0.25);
export const mirror = (glass: string, frame = '#d9a066') => e(0, -84, 60, 84, frame) + inside(`<ellipse cx="0" cy="-84" rx="50" ry="74"/>`, glass) + l('M-30-130Q-20-144-6-150', '#fff', 5, 0.6);
export const crown = (f = '#ffd34e') => p('M-34 0L-40-40L-18-22L0-50L18-22L40-40L34 0Z', f) + r(-34, -4, 68, 11, '#e0a92e', 3) + c(-40, -42, 5, '#e4572e') + c(0, -52, 6, '#e4572e') + c(40, -42, 5, '#e4572e') + c(0, 1, 4, '#4d96ff');
export const topHat = (f = '#2c2a4a', band = '#e4572e') => e(0, 0, 70, 13, f) + p('M-42-2L-46-80Q0-92 46-80L42-2Q0 8-42-2Z', f) + p('M-43-22Q0-12 43-22L42-4Q0 8-42-4Z', band);
export const mask = (f = '#fff7e0', a = '#e4572e', happy = true) => p('M-26-34Q0-42 26-34Q32 18 0 36Q-32 18-26-34Z', f) + p('M-18-14Q-10-22-4-12Q-10-6-18-14ZM18-14Q10-22 4-12Q10-6 18-14Z', '#33304f') + l(happy ? 'M-11 10Q0 22 11 10' : 'M-11 18Q0 6 11 18', '#33304f', 4) + c(-16, 2, 4, a) + c(16, 2, 4, a);
export const heart = (f = '#e4405a') => p('M0 34Q-48 2-36-22Q-22-42 0-18Q22-42 36-22Q48 2 0 34Z', f);
export const gear = (f = '#f2a93b', hole = '#fff7e0', teeth = 10) => many(teeth, (i) => at(0, 0, 1, r(-7, -48, 14, 16, f, 2), (i * 360) / teeth)) + c(0, 0, 38, f) + c(0, 0, 14, hole);
export const carriage = (f = '#e4572e', lit = '#ffe48a') => r(-32, -34, 64, 30, f, 5) + r(-24, -27, 13, 11, lit, 2) + r(-6, -27, 13, 11, lit, 2) + r(12, -27, 13, 11, lit, 2) + c(-18, -2, 6, '#33304f') + c(18, -2, 6, '#33304f');
export const engine = (f = '#33304f', a = '#e4572e') => r(-34, -28, 48, 22, f, 7) + r(8, -48, 26, 42, a, 4) + r(14, -42, 14, 14, '#ffe48a', 2) + p('M-28-28L-32-50H-14L-18-28Z', f) + p('M-34-8L-48 2H-30Z', a) + c(-20, -1, 8, a) + c(2, -1, 8, a) + c(24, -1, 8, a);
export const bicycle = (f = '#e4572e') => l('M-34 0a20 20 0 1 0 .1 0ZM34 0a20 20 0 1 0 .1 0Z', '#33304f', 4) + l('M-34-20L-12-52L24-52L0-20ZM-12-52L0-20M34-20L20-64M20-64L30-68M-16-60L-8-60M-12-52L-14-60', f, 4.5);
export const rocket = (f = '#fff7e0', a = '#e4572e') => p('M-20-20L-36 6L-16 0ZM20-20L36 6L16 0Z', a) + p('M0-110Q26-78 20 0H-20Q-26-78 0-110Z', f) + p('M0-110Q14-94 18-76H-18Q-14-94 0-110Z', a) + c(0, -54, 10, '#4d96ff') + c(0, -54, 6, '#cfe6f5');
export const flame = p('M-14 0Q-18 26 0 48Q18 26 14 0Z', '#ff9f1c') + p('M-7 0Q-9 16 0 28Q9 16 7 0Z', '#fff3a8');
export const planet = (rad: number, f: string, ring?: string) => (ring ? at(0, 0, 1, l(`M${-rad * 1.7} 0A${rad * 1.7} ${rad * 0.42} 0 0 1 ${rad * 1.7} 0`, ring, rad * 0.16), -14) : '') + c(0, 0, rad, f) + inside(`<circle r="${rad}"/>`, e(-rad * 0.2, -rad * 0.35, rad, rad * 0.14, '#fff', 0.2) + e(rad * 0.3, rad * 0.25, rad, rad * 0.18, '#000', 0.12)) + (ring ? at(0, 0, 1, l(`M${-rad * 1.7} 0A${rad * 1.7} ${rad * 0.42} 0 0 0 ${rad * 1.7} 0`, ring, rad * 0.16), -14) : '');
export const cage = (f = '#ffd34e', w = 60, h = 110) => l(`M${-w} 0V${-h * 0.55}Q${-w} ${-h} 0 ${-h}Q${w} ${-h} ${w} ${-h * 0.55}V0`, f, 4) + many(5, (i) => { const x = -w + ((i + 1) * w) / 3; return l(`M${n(x)} 0V${n(-h * 0.55)}Q${n(x)} ${-h * 0.92} 0 ${-h}`, f, 2.6); }) + r(-w - 5, -2, w * 2 + 10, 9, f, 3) + l(`M0 ${-h}v-10`, f, 4) + c(0, -h - 16, 6, 'none') + l(`M-6 ${-h - 16}a6 6 0 1 1 .1 1`, f, 3);
export const bottle = (body: string, glass = '#cfeee8') => { const s = 'M-16-170H16V-128Q56-112 56-70V-14Q56 0 42 0H-42Q-56 0-56-14V-70Q-56-112-16-128Z'; return p(s, glass, 0.35) + inside(`<path d="${s}"/>`, body) + l(s, '#fff', 4, 0.75) + r(-14, -190, 28, 26, '#b5804f', 4) + l('M-44-70Q-44-98-24-110', '#fff', 5, 0.6); };
export const box = (f = '#8d4fb0', ribbon = '#ffd34e') => r(-50, -58, 100, 58, f, 3) + r(-9, -58, 18, 58, ribbon);
export const lid = (f = '#8d4fb0', ribbon = '#ffd34e') => r(-57, -18, 114, 18, f, 3) + r(-9, -18, 18, 18, ribbon) + p('M0-18Q-34-48-36-24Q-30-14 0-18Q34-48 36-24Q30-14 0-18Z', ribbon);
export const suitcase = (f = '#a8643c') => l('M-16-58V-70H16V-58', '#5a3a2a', 6) + r(-44, -58, 88, 58, f, 8) + r(-30, -58, 8, 58, '#5a3a2a') + r(22, -58, 8, 58, '#5a3a2a');
export const tv = (screen: string, f = '#a8643c') => l('M-14-96L-34-126M14-96L34-126', '#33304f', 4) + r(-62, -96, 124, 88, f, 12) + inside('<rect x="-50" y="-86" width="78" height="66" rx="10"/>', screen) + c(45, -70, 6, '#33304f') + c(45, -50, 6, '#33304f') + l('M-40-6L-48 6M40-6L48 6', '#33304f', 6);
export const radio = (f = '#c8553d') => l('M30-62L52-104', '#33304f', 3.5) + r(-56, -62, 112, 62, f, 10) + c(-24, -31, 20, '#33304f') + c(-24, -31, 12, '#8c93a8') + r(8, -50, 38, 16, '#ffe48a', 3) + c(16, -18, 6, '#fff7e0') + c(36, -18, 6, '#fff7e0');
export const telescope = (f = '#c98b52') => l('M0-50L-24 0M0-50L22 0M0-50V0', '#5a3a2a', 6) + at(0, -56, 1, r(-52, -12, 60, 24, f, 4) + r(4, -9, 34, 18, '#8a5a34', 3) + r(-58, -15, 11, 30, '#ffd34e', 3), 28);
export const violin = (f = '#b5602e') => r(-5, -130, 10, 70, '#3b2418', 2) + p('M-9-130Q0-150 9-130Z', '#3b2418') + p('M0-74Q34-74 28-46Q20-34 30-20Q46 20 0 22Q-46 20-30-20Q-20-34-28-46Q-34-74 0-74Z', f) + l('M-3-120V6M3-120V6', '#fff7e0', 1.5) + r(-12, -14, 24, 4, '#3b2418') + l('M-17-30q6 8 0 18M17-30q-6 8 0 18', '#3b2418', 3);
export const note = (f = '#33304f') => e(-8, 0, 8, 6, f) + l('M-1-1V-34L16-28', f, 4);
export const anchor = (f = '#33304f') => l('M0-52V40M-18-34H18M-36 12Q-32 42 0 42Q32 42 36 12', f, 9) + `<circle cy="-62" r="10" fill="none" stroke="${f}" stroke-width="7"/>` + p('M-46 20L-36-2L-24 18ZM46 20L36-2L24 18Z', f);
export const feather = (f = '#fff', q = '#9fb4c7') => p('M0 60Q-30 10-10-50Q0-66 8-60Q34-10 0 60Z', f) + l('M0 78Q-4 10 2-46M-2 30L-16 14M-2 10L-17-8M0-10L-12-26M1 24L14 8M1 2L18-16', q, 2.5);
export const pawn = (f = '#f7f3e8') => r(-26, -10, 52, 10, f, 4) + p('M-18-10Q-8-34-9-54H9Q8-34 18-10Z', f) + r(-15, -60, 30, 8, f, 4) + c(0, -76, 17, f);
export const knight = (f = '#2c2a4a') => r(-34, -12, 68, 12, f, 4) + p('M-26-12Q-24-44-4-62Q-22-54-38-50Q-46-60-36-72L-10-102L-4-118L8-104Q42-84 28-12Z', f) + c(-6, -86, 3.5, '#fff') + l('M12-100Q30-74 22-40', '#fff', 3, 0.25);
export const shoe = (f = '#a8643c', sole = '#5a3a2a') => p('M-60-14Q-66-90-52-110H2Q0-66 30-52Q76-42 78-12H-60Z', f) + r(-64, -14, 146, 14, sole, 6) + l('M2-88L-18-80M6-72L-14-64M16-58L-2-48', '#fff7e0', 5);
export const glasses = (left: string, right: string, f = '#33304f') => inside('<circle cx="-48" r="40"/>', left) + inside('<circle cx="48" r="40"/>', right) + `<g fill="none" stroke="${f}" stroke-width="8"><circle cx="-48" r="40"/><circle cx="48" r="40"/><path d="M-9-6Q0-14 9-6M-87-8L-106-22M87-8L106-22"/></g>`;
export const apple = (f = '#e4405a') => l('M2-86Q0-106 12-116', '#5a3a2a', 6) + p('M8-104Q30-124 48-106Q32-88 8-104Z', '#5fae6e') + p('M0-84Q-24-98-52-84Q-78-52-48-12Q-28 10 0-2Q28 10 48-12Q78-52 52-84Q24-98 0-84Z', f) + e(-38, -58, 8, 16, '#fff', 0.3);
export const phone = (f = '#e4405a') => p('M-46 0Q-48-34-22-44H22Q48-34 46 0Z', f) + c(0, -20, 15, '#fff7e0') + many(8, (i) => at(0, -20, 1, c(0, -10, 2, '#33304f'), i * 45)) + p('M-58-46Q-62-68-40-70H40Q62-68 58-46H34Q34-56 26-56H-26Q-34-56-34-46Z', f);
export const signpost = (f = '#a8643c') => l('M0 0V-110', '#6b4530', 8) + p('M-4-104H40L54-94L40-84H-4Z', f) + p('M4-76H-40L-54-66L-40-56H4Z', '#d9a066') + p('M-4-48H34L46-40L34-32H-4Z', '#c98b52');
export const die = (f = '#fff7e0', d = '#e4405a') => r(-26, -26, 52, 52, f, 9) + [[-13, -13], [13, 13], [0, 0], [13, -13], [-13, 13]].map(([x, y]) => c(x, y, 5, d)).join('');
export const compass = (f = '#ffd34e') => c(0, 0, 60, f) + c(0, 0, 50, '#fff7e0') + star(0, 0, 4.4, '#d5c49a', 45) + star(0, 0, 4.6, '#8a5a34') + at(0, 0, 1, p('M-8 0L0-42L8 0Z', '#e4405a') + p('M-8 0L0 42L8 0Z', '#33304f'), 28) + c(0, 0, 5, '#33304f');
export const bell = (f = '#ffd34e') => c(0, 6, 9, '#b5702e') + p('M-40 0Q-26-14-26-46Q-24-74 0-74Q24-74 26-46Q26-14 40 0Z', f) + c(0, -78, 6, f) + l('M-14-54Q-14-24-22-10', '#fff', 5, 0.4);
export const fire = p('M0-84Q36-44 28-14Q22 6 0 6Q-22 6-28-14Q-32-36-14-50Q-10-36-4-38Q-8-62 0-84Z', '#ff7a2e') + p('M2-46Q18-24 12-8Q8 4 0 4Q-12 4-13-10Q-12-22-3-28Q0-36 2-46Z', '#ffd95a') + l('M-30 8L30-2M-30-2L30 8', '#6b4530', 9);
export const snowman = () => c(0, -24, 28, '#fff') + c(0, -64, 21, '#fff') + c(0, -95, 16, '#fff') + eye(-6, -98, 2.2) + eye(6, -98, 2.2) + p('M0-94L20-90L0-88Z', '#ff9f1c') + l('M-20-68L-44-84M20-68L44-80', '#5a3a2a', 4) + p('M-15-82Q0-74 15-82V-75Q0-68-15-75Z', '#e4405a') + r(8, -78, 8, 22, '#e4405a', 2);
export const eyeBig = (iris = '#3f8f8f', lid2 = '#fff') => p('M-60 0Q0-52 60 0Q0 52-60 0Z', lid2) + c(0, 0, 25, iris) + c(0, 0, 12, '#1c1830') + c(8, -8, 6, '#fff');
/** An open hand, palm up, seen from the side. */
export const hand = (skin = '#f0c29b', cuff = '#4d4a8f') => p('M-20 70L-30 170H46L34 70Z', cuff) + p('M-24 80Q-40 40-84 22Q-104 12-96 2Q-86-6-62 6L-30 18H56Q92 6 104-10Q116-14 114 0Q104 26 74 44Q48 58 38 80Z', skin) + l('M-20 22Q10 32 44 22', '#000', 2.5, 0.15);
export const puzzle = (x: number, y: number, s: number) => `M${x} ${y}h${s * 0.38}q-${s * 0.1}-${s * 0.2} ${s * 0.12}-${s * 0.2}t${s * 0.12} ${s * 0.2}h${s * 0.38}v${s * 0.38}q${s * 0.2}-${s * 0.1} ${s * 0.2} ${s * 0.12}t-${s * 0.2} ${s * 0.12}v${s * 0.38}h-${s}Z`;
export const wall = (f: string, line: string, y0 = 0, y1 = H) => {
  const d = dice(Math.round(y1 + f.charCodeAt(3)));
  let s = r(0, y0, W, y1 - y0, f);
  for (let y = y0, k = 0; y < y1; y += 24, k++) for (let x = k % 2 ? -25 : 0; x < W; x += 50) { const v = d(); s += `<rect x="${x + 1}" y="${y + 1}" width="48" height="22" rx="2" fill="${v > 0.5 ? '#fff' : '#000'}" opacity="${n2(Math.abs(v - 0.5) * 0.26)}"/>` + (v > 0.9 ? l(`M${x + 14} ${y + 3}l5 7l-4 5l6 6`, line, 1.4) : ''); if (x === 0) s += l(`M0 ${y}H${W}`, line, 2); s += l(`M${x} ${y}v24`, line, 2); }
  return `<g>${s}</g>`;
};
// ---------- light, shadow and paper ----------
/** Wraps a scene: every shape on the top level gets soft light, a shadow and a painted surface. */
export const finish = (body: string, seed: number) => {
  const filter = (id: string, edge: number, light: number, dark: number, drop: number, blur: number) => `<filter id="${id}" x="-0.2" y="-0.2" width="1.4" height="1.4" color-interpolation-filters="sRGB">
<feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="${seed}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="${edge}" xChannelSelector="R" yChannelSelector="G" result="a"/>
<feColorMatrix in="n" values="0 0 0 0 0.1 0 0 0 0 0.06 0 0 0 0 0.2 0.5 0 0 0 -0.2" result="m"/><feComposite in="m" in2="a" operator="in" result="wash"/>
<feColorMatrix in="a" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0" result="s"/><feGaussianBlur in="s" stdDeviation="${blur}" result="b"/>
<feOffset in="b" dx="${-blur}" dy="${-blur * 1.3}" result="o1"/><feFlood flood-color="#160c30" flood-opacity="${dark}"/><feComposite in2="o1" operator="out"/><feComposite in2="s" operator="in" result="shade"/>
<feOffset in="b" dx="${blur * 0.8}" dy="${blur}" result="o2"/><feFlood flood-color="#fff6dc" flood-opacity="${light}"/><feComposite in2="o2" operator="out"/><feComposite in2="s" operator="in" result="shine"/>
<feOffset in="b" dx="2" dy="4" result="o3"/><feFlood flood-color="#0c0822" flood-opacity="${drop}"/><feComposite in2="o3" operator="in" result="cast"/>
<feMerge><feMergeNode in="cast"/><feMergeNode in="a"/><feMergeNode in="wash"/><feMergeNode in="shade"/><feMergeNode in="shine"/></feMerge></filter>`;
  return `<defs>${filter('fx', 1.6, 0.5, 0.42, 0.38, 3)}${filter('land', 5, 0.38, 0.3, 0.35, 7)}
<filter id="paper" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="2" seed="${seed}"/><feColorMatrix values="0 0 0 0 0.5 0 0 0 0 0.5 0 0 0 0 0.5 0 0 0 0 1" result="g"/><feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="2" seed="${seed}"/><feColorMatrix values="1.1 0 0 0 -0.05 1.1 0 0 0 -0.05 1.1 0 0 0 -0.05 0 0 0 0 1"/></filter>
<filter id="paint" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="0.006 0.016" numOctaves="4" seed="${seed + 9}"/><feColorMatrix values="2 0 0 0 -0.5 2 0 0 0 -0.5 2 0 0 0 -0.5 0 0 0 0 1"/></filter>
<radialGradient id="edge" cx="0.46" cy="0.42" r="0.78"><stop offset="0.5" stop-color="#1a0f33" stop-opacity="0"/><stop offset="1" stop-color="#1a0f33" stop-opacity="0.5"/></radialGradient>
<linearGradient id="beam" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff3d0" stop-opacity="0.24"/><stop offset="0.5" stop-color="#fff3d0" stop-opacity="0"/></linearGradient></defs>
<style>#card>g[transform],#card>circle:not([fill^=url]),#card>ellipse{filter:url(#fx)}#card>path:not([fill=none]){filter:url(#land)}</style>
<g id="card">${body}</g>
<rect width="${W}" height="${H}" filter="url(#paint)" opacity="0.34" style="mix-blend-mode:soft-light"/><rect width="${W}" height="${H}" filter="url(#paper)" opacity="0.3" style="mix-blend-mode:soft-light"/>
<rect width="${W}" height="${H}" fill="url(#beam)"/><rect width="${W}" height="${H}" fill="url(#edge)"/>`;
};
