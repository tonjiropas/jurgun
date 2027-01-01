/** Smaller things that fill the scenes: rooms, frames, plants, paper, traces of people. Feet or base at 0,0 unless noted. */
import { W, H, c, e, r, p, l, at, many, dice, inside, fade, star, leaf, person, book, flower, candle, wing, note } from './draw';

const f1 = (v: number) => Math.round(v * 10) / 10;
export const flat = (body: string) => `<g>${body}</g>`;
export const faint = (o: number, body: string) => `<g opacity="${o}">${body}</g>`;

// ---------- rooms ----------
export const planks = (y: number, f: string, seed = 1) => {
  const d = dice(seed);
  return r(0, y, W, H - y, f) + flat(many(9, (i) => { const t = i / 8; return l(`M${f1(-160 + t * 720)} ${H}L${f1(60 + t * 280)} ${y}`, '#000', 1.8, 0.28); }) + many(16, () => { const yy = d(y + 6, H); return l(`M${f1(d(0, W))} ${f1(yy)}h${f1(d(10, 34))}`, '#000', 1.4, 0.22); }) + many(8, () => e(d(0, W), d(y + 10, H), 5, 2, '#000', 0.16)) + r(0, y - 7, W, 9, '#000', 0, 0.22));
};
/** Wallpaper: a small motif repeated in rows. */
export const paper = (f: string, motif: string, y1 = 480, gap = 40) => r(0, 0, W, y1, f) + flat(many(Math.ceil(y1 / gap) * 11, (i) => { const row = Math.floor(i / 11); return at((i % 11) * gap + (row % 2 ? gap / 2 : 0), row * gap + 14, 1, motif); }));
export const sprig = (f = '#fff', o = 0.16) => faint(o, l('M0 9V-6M0 4l-6-5M0 0l6-5', f, 1.8) + c(0, -8, 2.6, f) + c(-7, -2, 1.8, f) + c(7, -6, 1.8, f));
export const rug = (x: number, y: number, rx: number, ry: number, f: string, g = '#ffe9a8') => flat(e(x, y, rx, ry, f) + `<g fill="none" stroke="${g}" stroke-width="2.4" opacity="0.7"><ellipse cx="${x}" cy="${y}" rx="${rx * 0.86}" ry="${ry * 0.8}"/><ellipse cx="${x}" cy="${y}" rx="${rx * 0.5}" ry="${ry * 0.45}" stroke-dasharray="7 5"/></g>` + many(24, (i) => { const a = (i / 24) * 6.283; return l(`M${f1(x + Math.cos(a) * rx)} ${f1(y + Math.sin(a) * ry)}l${f1(Math.cos(a) * 7)} ${f1(Math.sin(a) * 5)}`, g, 1.8, 0.8); }));
/** Top left corner at 0,0. */
export const pane = (w: number, h: number, scene: string, frame = '#8a5a34', cloth = '') => inside(`<rect width="${w}" height="${h}" rx="3"/>`, scene) + `<rect width="${w}" height="${h}" rx="3" fill="none" stroke="${frame}" stroke-width="7"/>` + l(`M${w / 2} 0V${h}M0 ${f1(h * 0.45)}H${w}`, frame, 4) + r(-10, h, w + 20, 9, frame, 2) + (cloth ? p(`M-8-6H${f1(w * 0.36)}Q${f1(w * 0.2)} ${f1(h * 0.4)}-8 ${f1(h * 0.8)}ZM${w + 8}-6H${f1(w * 0.64)}Q${f1(w * 0.8)} ${f1(h * 0.4)} ${w + 8} ${f1(h * 0.8)}Z`, cloth, 0.9) + r(-14, -10, w + 28, 6, frame, 3) : '');
/** A picture frame, centred. */
export const frame = (w: number, h: number, scene: string, f = '#c9954a') => r(-w / 2 - 7, -h / 2 - 7, w + 14, h + 14, f, 2) + r(-w / 2 - 3, -h / 2 - 3, w + 6, h + 6, '#000', 1, 0.3) + `<g transform="translate(${-w / 2} ${-h / 2})">${inside(`<rect width="${w}" height="${h}"/>`, scene)}</g>` + [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => c(a * (w / 2 + 4), b * (h / 2 + 4), 3, '#fff', 0.45)).join('');
export const stool = (f = '#8a5a34') => l('M-12-30L-17 0M12-30L17 0M-14-14H14', f, 4) + e(0, -32, 18, 5, f);
export const sofa = (f = '#a34a5a') => r(-60, -56, 120, 40, f, 14) + r(-66, -36, 20, 34, f, 8) + r(46, -36, 20, 34, f, 8) + r(-48, -28, 96, 20, f, 6) + l('M0-28v18M-36-46v0M-12-46v0M12-46v0M36-46v0', '#000', 3, 0.35) + l('M-54-2v5M54-2v5', '#4a2f2a', 5);
export const floorLamp = (f = '#ffe48a') => l('M0 0V-110', '#4a3a3a', 4) + e(0, 0, 15, 4, '#4a3a3a') + p('M-15-138H15L25-106H-25Z', f) + l('M14-106v16', '#fff', 1.4);
export const shelf = (w: number, seed = 1) => { const d = dice(seed); let x = -w / 2 + 3; let s = r(-w / 2, 0, w, 7, '#6b4530'); while (x < w / 2 - 12) { const q = d(6, 12); const h = d(22, 36); s += d() > 0.88 ? at(x + 6, -12, 0.5, c(0, 0, 14, '#cfe6f5') + r(-8, 14, 16, 8, '#6b4530')) : r(x, -h, q, h, ['#a34a5a', '#3f6f8f', '#c9954a', '#4f7a5a', '#6b4a8a', '#e0d0b0'][Math.floor(d(0, 6))], 1) + r(x + 1, -h + 5, q - 2, 2, '#fff', 0, 0.45) + r(x + 1, -8, q - 2, 1.5, '#fff', 0, 0.4); x += q + 1; } return s; };
export const curtain = (f: string, side = 1) => p('M0 0H110Q96 150 46 300Q30 440 24 600H0Z', f) + many(4, (i) => l(`M${18 + i * 24} 0Q${16 + i * 19} 170 ${10 + i * 9} 330T${6 + i * 5} 600`, '#000', 5, 0.17)) + l('M52 290L0 330', '#ffd34e', 7);
export const pot = (f = '#c8703a') => p('M-20-30H20L14 0H-14Z', f) + r(-23, -36, 46, 8, f, 2) + l('M-14-18h28', '#000', 2, 0.2);
export const stack = (count: number, seed = 1) => { const d = dice(seed); return many(count, (i) => { const w = d(38, 54); return r(-w / 2 + d(-5, 5), -9 - i * 9, w, 9, ['#a34a5a', '#3f6f8f', '#c9954a', '#4f7a5a', '#6b4a8a'][Math.floor(d(0, 5))], 2) + r(w / 2 - 9, -7 - i * 9, 7, 5, '#fff7e0'); }); };

// ---------- time ----------
export const hourglass = (top: string, bottom: string, f = '#a8643c') => {
  const up = 'M-62-190H62Q62-130 8-102H-8Q-62-130-62-190Z'; const low = 'M-8-98H8Q62-70 62-10H-62Q-62-70-8-98Z';
  return p(up, '#e6f5f2', 0.42) + p(low, '#e6f5f2', 0.42) + inside(`<path d="${up}"/>`, top) + inside(`<path d="${low}"/>`, bottom) + l(up + low, '#fff', 3, 0.8) + r(-76, -204, 152, 15, f, 5) + r(-76, -11, 152, 15, f, 5) + l('M-68-190V-10M68-190V-10', f, 6) + many(4, (i) => c(-68 + (i % 2) * 136, i < 2 ? -150 : -50, 6, f)) + l('M-46-176q2 22 16 38', '#fff', 5, 0.55);
};
export const sand = (y: number, f = '#e8c07a') => p(`M-70 0V${y + 26}Q-30 ${y + 20} 0 ${y}Q30 ${y + 20} 70 ${y + 26}V0Z`, f);

// ---------- nature ----------
export const grass = (y0: number, y1: number, count: number, seed = 1, f = '#1f5a3a') => { const d = dice(seed); return flat(many(count, () => { const x = d(0, W); const y = d(y0, y1); return l(`M${f1(x)} ${f1(y)}q${f1(d(-3, 3))} -9 ${f1(d(-7, 7))} ${f1(d(-26, -12))}`, f, 2, 0.75); })); };
export const petals = (count: number, seed: number, colors: string[], y0 = 0, y1 = H, x0 = 0, x1 = W) => { const d = dice(seed); return flat(many(count, (i) => at(d(x0, x1), d(y0, y1), d(0.6, 1.3), e(0, 0, 5, 2.6, colors[i % colors.length], 0.9), Math.round(d(0, 180))))); };
export const motes = (count: number, seed: number, f = '#ffe9a8', y0 = 0, y1 = H, x0 = 0, x1 = W) => { const d = dice(seed); return flat(many(count, () => { const x = d(x0, x1); const y = d(y0, y1); const q = d(1, 2.6); return c(x, y, q * 3, f, 0.16) + c(x, y, q, f, 0.9); })); };
/** A creeper along a curve, with leaves and a few buds. */
export const vine = (x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, count = 9, f = '#3f8f5f', bud = '#ff9ab5') => flat(l(`M${x0} ${y0}Q${cx} ${cy} ${x1} ${y1}`, f, 3.5) + many(count, (i) => { const t = (i + 0.5) / count; const x = (1 - t) ** 2 * x0 + 2 * t * (1 - t) * cx + t * t * x1; const y = (1 - t) ** 2 * y0 + 2 * t * (1 - t) * cy + t * t * y1; return at(x, y, 0.42, leaf(f), i % 2 ? 60 : -70) + (i % 3 === 1 ? c(x + 5, y - 6, 3.6, bud) + c(x + 5, y - 6, 1.4, '#fff') : ''); }));
export const roots = (f = '#6b4530', s = 1) => l('M0 0Q-6 40-50 60T-110 120M-34 52Q-40 90-20 130M0 0Q4 50 10 90T-10 170M0 0Q10 36 60 56T120 110M44 48Q60 90 50 140M80 66Q110 70 140 60M-70 76Q-110 78-140 70', f, 8 * s) + l('M-110 120l-18 22M-110 120l4 26M-20 130l-12 24M-20 130l12 18M-10 170l-14 20M-10 170l12 24M120 110l20 18M120 110l-2 26M50 140l-12 22M50 140l14 18', f, 3.4 * s);
export const nest = (eggs: string[] = ['#cfe6f5', '#fff7e0', '#cfe6f5']) => eggs.map((f, i) => e((i - (eggs.length - 1) / 2) * 15, -15, 9, 12, f)).join('') + p('M-36-14Q0-4 36-14Q32 12 0 13Q-32 12-36-14Z', '#8a5f34') + l('M-38-12Q0 0 38-12M-34-4Q0 8 34-4M-28 4Q0 14 28 4M-40-16l12 8M40-17l-14 9M-22 10l-10 7M20 11l12 5', '#5a3a1e', 2.2, 0.8);
export const cocoon = (f = '#c9b48a') => l('M0-70V-48', f, 3) + p('M0-52Q24-30 16 14Q8 36 0 38Q-8 36-16 14Q-24-30 0-52Z', f) + l('M-15-26Q0-16 15-28M-18-8Q0 4 18-10M-16 10Q0 20 16 8M-11 26Q0 32 11 24', '#6b5434', 2, 0.6);
export const dandelion = (h: number) => l(`M0 0Q6 ${-h / 2} 0 ${-h}`, '#6f9f5a', 4) + p('M0 0Q-30-6-44-30Q-34-24-30-32Q-20-20-14-26Q-8-10 0 0Q30-6 44-26Q34-22 30-30Q18-20 12-24Q6-10 0 0Z', '#4f8a4a') + many(30, (i) => { const a = i * 0.2094; const q = 24 + (i % 3) * 8; return l(`M0 ${-h}L${f1(Math.cos(a) * q)} ${f1(-h + Math.sin(a) * q)}`, '#fff', 1, 0.7) + star(Math.cos(a) * q, -h + Math.sin(a) * q, 0.45, '#fff', i * 12); }) + c(0, -h, 5, '#a8844a');
export const seedling = (f = '#7cc46a') => l('M0 0Q-2-14 0-24', '#4f9a4a', 3) + p('M0-22Q-20-24-22-38Q-4-38 0-22ZM0-22Q18-28 24-44Q4-44 0-22Z', f);
export const rock = (w: number, h: number, f = '#8a8f9f') => p(`M${-w / 2} 0Q${f1(-w * 0.56)} ${f1(-h * 0.6)} ${f1(-w * 0.2)} ${f1(-h * 0.92)}Q${f1(w * 0.12)} ${f1(-h * 1.1)} ${f1(w * 0.36)} ${f1(-h * 0.7)}Q${f1(w * 0.6)} ${f1(-h * 0.3)} ${w / 2} 0Z`, f) + l(`M${f1(-w * 0.2)} ${f1(-h * 0.8)}l${f1(w * 0.1)} ${f1(h * 0.3)}l${f1(-w * 0.08)} ${f1(h * 0.2)}M${f1(w * 0.2)} ${f1(-h * 0.7)}l${f1(w * 0.06)} ${f1(h * 0.3)}`, '#000', 1.6, 0.28) + e(-w * 0.26, -h * 0.4, w * 0.07, h * 0.05, '#7f9f5f', 0.7);
export const reeds = (count: number, seed = 1) => { const d = dice(seed); return many(count, () => { const x = d(-30, 30); const h = d(40, 90); return l(`M${f1(x)} 0Q${f1(x + 3)} ${f1(-h / 2)} ${f1(x + d(-6, 6))} ${f1(-h)}`, '#4f7a4a', 2.6) + (d() > 0.45 ? r(x - 3, -h - 6, 6, 18, '#6b4530', 3) : ''); }); };
export const coral = (f = '#ff7a8a') => l('M0 0V-34M0-16Q-20-20-20-44M0-22Q18-26 20-52M-20-32l-12-10M20-38l12-8M0-34l-8-18M0-34l8-14', f, 6);

// ---------- creatures ----------
const dot = (x: number, y: number, q = 2) => c(x, y, q, '#1c1830');
export const wolf = (f = '#5a6478') => l('M-26-34L-28 0M-14-32L-14 0M26-34L24 0M36-34L40 0', f, 7) + p('M-34-58Q0-68 40-56Q48-40 38-30H-24Q-38-38-34-58Z', f) + p('M36-54Q70-50 74-20Q56-30 38-38Z', f) + p('M-28-44Q-40-84-52-88L-50-104L-40-92L-34-102L-28-86Q-16-74-14-52Z', f) + p('M-50-90L-80-76Q-80-70-72-70L-46-70Z', f) + dot(-50, -83, 2.2) + c(-79, -75, 3, '#1c1830') + l('M-30-60q6 10 2 20M-18-58q6 8 4 16M0-60q4 6 2 12', '#fff', 2, 0.3);
export const lamb = (f = '#fff7ea') => l('M-16-18V0M-6-18V0M12-18V0M20-18V0', '#5a4a4a', 5) + many(9, (i) => c(-20 + (i % 5) * 10, i < 5 ? -26 : -38, 11, f)) + e(-34, -42, 10, 12, '#5a4a4a') + c(-32, -54, 8, f) + dot(-38, -44, 1.6) + l('M-25-46l9 3', '#5a4a4a', 5);
export const swan = (f = '#fff') => p('M-30-6Q-34-30 0-28Q40-26 56-44Q56-4 20 2H-16Q-28 2-30-6Z', f) + l('M-24-14Q-46-44-30-62Q-18-74-24-84', f, 9) + p('M-30-88L-46-80L-30-78Z', '#ff9f1c') + dot(-27, -84, 1.8) + l('M0-22Q22-18 40-32M4-12Q24-8 44-22', '#8f9fc9', 2, 0.6);
export const mouse = (f = '#9a90a0') => l('M14-4q16 4 20-10', f, 2.5) + p('M-16 0Q-12-20 4-18Q18-16 16 0Z', f) + c(-3, -20, 5.5, f) + c(-3, -20, 3, '#ffb3c7') + dot(-9, -9, 1.5) + c(-17, -3, 1.8, '#ff7aa2');
/** A folded paper crane, centred. */
export const crane = (f = '#fff', g = '#d9dfee') => p('M-6 6L-44-30L-10-8Z', g) + p('M0 8L-20-44L16-6Z', f) + p('M4 8L38-40L20 0Z', g) + p('M-14 4L26 2L4 18Z', f) + p('M20 2L46-8L24 10Z', f) + l('M-6 6L-20-44M4 8L38-40', '#8f9fc9', 1, 0.6);
export const spider = () => e(0, 0, 9, 11, '#2a2440') + c(0, -13, 6, '#2a2440') + l('M-7-6l-14-8l-6 8M-8 0l-16 0l-5 10M-7 6l-12 8l-2 10M7-6l14-8l6 8M8 0l16 0l5 10M7 6l12 8l2 10', '#2a2440', 2.4) + c(-2, -15, 1.3, '#fff') + c(2.4, -15, 1.3, '#fff');
export const horse = (f = '#f7ead2', a = '#e4405a') => l('M-26-40L-38-14L-28-4M-16-36L-10-10L-20-2M26-40L40-18L32-6M34-42L52-26L50-10', f, 6) + p('M-34-54Q0-62 34-60Q46-50 34-36Q0-30-26-34Q-40-40-34-54Z', f) + p('M-34-40Q-50-76-40-92L-36-102L-30-94Q-16-80-12-54Z', f) + p('M-40-94Q-62-82-64-70Q-58-64-50-68L-34-74Z', f) + l('M-30-94Q-12-84-10-58M34-56Q56-54 54-30', a, 6) + p('M-10-62H16L12-44H-6Z', a) + dot(-44, -84, 2) + l('M-60-74L-38-72M-12-60L-36-68', '#ffd34e', 2);

// ---------- things people leave ----------
export const paperSheet = (f = '#fff7e0') => r(-13, -17, 26, 34, f, 1) + l('M-8-10H8M-8-4H8M-8 2H5M-8 8H7', '#6b5a7a', 1.4, 0.55);
export const coat = (f: string, s = 1) => at(0, 0, s, l('M-6-4Q0-14 4-8T0-2', '#c9c0d0', 2.4) + p('M-6-2Q0 2 6-2L22 8L30 48L20 50L16 28L20 82H-20L-16 28L-20 50L-30 48L-22 8Z', f) + l('M0 2V80M-12 54h8M12 54h-8', '#000', 1.6, 0.3) + many(4, (i) => c(4, 16 + i * 14, 1.8, '#fff', 0.8)));
export const shoes = (f = '#8a4a3a', s = 1) => at(0, 0, s, p('M-22 0V-14H-12Q-10-6 0-5V0ZM2 0V-14H12Q14-6 24-5V0Z', f) + l('M-22 0H0M2 0H24', '#2a1c28', 2.4));
export const prints = (x0: number, y0: number, x1: number, y1: number, count: number, f = '#3a2a3a', o = 0.4) => { const a = Math.atan2(y1 - y0, x1 - x0); return flat(many(count, (i) => { const t = i / Math.max(1, count - 1); const k = i % 2 ? 5 : -5; return at(x0 + (x1 - x0) * t - Math.sin(a) * k, y0 + (y1 - y0) * t + Math.cos(a) * k, 1, e(0, 0, 5.5, 2.6, f, o), Math.round((a * 180) / Math.PI)); })); };
export const thread = (d: string, w = 3) => l(d, '#d42a45', w);
export const smoke = (s: number, f = '#fff', o = 0.5) => at(0, 0, s, l('M0 0Q-16-20 0-38T2-76T-6-116', f, 9, o * 0.6) + l('M4-6Q-10-26 6-44T8-80', f, 4, o));
export const cracks = (f = '#3a2a3a', o = 0.6) => l('M0 0L14 22L6 40L24 62L18 88M14 22L36 30L44 50M6 40L-16 52L-20 76M24 62L46 72', f, 2.6, o);
export const bunting = (x0: number, y0: number, x1: number, y1: number, sag = 24, count = 9) => flat(l(`M${x0} ${y0}Q${(x0 + x1) / 2} ${(y0 + y1) / 2 + sag * 2} ${x1} ${y1}`, '#fff', 1.6, 0.8) + many(count, (i) => { const t = (i + 0.5) / count; const x = x0 + (x1 - x0) * t; const y = y0 + (y1 - y0) * t + 4 * t * (1 - t) * sag; return p(`M${f1(x - 7)} ${f1(y)}h14l-7 15Z`, ['#e4405a', '#ffd34e', '#4d96ff', '#4fae7a'][i % 4]); }));
export const bulbs = (x0: number, y0: number, x1: number, y1: number, sag = 24, count = 10) => flat(l(`M${x0} ${y0}Q${(x0 + x1) / 2} ${(y0 + y1) / 2 + sag * 2} ${x1} ${y1}`, '#2a2440', 1.8) + many(count, (i) => { const t = (i + 0.5) / count; const x = x0 + (x1 - x0) * t; const y = y0 + (y1 - y0) * t + 4 * t * (1 - t) * sag + 5; return c(x, y, 9, '#ffe48a', 0.25) + c(x, y, 3.4, '#ffe9a8'); }));
export const sword = (f = '#a9b2c0') => p('M-4 0L-5-70L0-84L5-70L4 0Z', f) + l('M-15 0H15', '#8a6a3a', 5) + l('M0 2V16', '#5a3a2a', 5) + c(0, 20, 4, '#8a6a3a') + l('M0-6V-66', '#000', 1.2, 0.3);
export const helmet = (f = '#5f6b52') => p('M-44 0Q-46-46 0-48Q46-46 44 0Z', f) + e(0, 0, 54, 7, f) + l('M-30-10Q-30-34-6-40', '#fff', 3, 0.25) + e(18, -24, 3, 3, '#000', 0.5);
export const arrow = (f = '#8a5a34') => l('M0 0H78', f, 4) + p('M0 0L-16-7L-12 0L-16 7Z', '#8f98a8') + p('M62 0L74-10H92L80 0L92 10H74Z', '#e4405a');
export const gramophone = (f = '#d9a03a') => r(-34, -22, 68, 22, '#6b3f2a', 3) + e(-2, -24, 28, 6, '#2a2440') + e(-2, -24, 9, 2, '#e4405a') + l('M22-24Q34-50 14-58', f, 5) + p('M18-54Q-6-72-54-60Q-40-100 10-104Q30-84 18-54Z', f) + e(-22, -82, 13, 34, '#7a4a1e', 1).replace('<ellipse', '<ellipse transform="rotate(52 -22 -82)"') + l('M34-10h10v-8', f, 3);
export const typewriter = (f = '#3f5f6f') => p('M-44 0L-36-26H36L44 0Z', f) + r(-38, -44, 76, 20, f, 6) + r(-46, -50, 92, 9, '#2a2440', 4) + c(-48, -46, 6, '#2a2440') + c(48, -46, 6, '#2a2440') + many(21, (i) => c(-30 + (i % 7) * 10, -20 + Math.floor(i / 7) * 7, 3, '#fff7e0'));
export const piano = (f = '#2c2038') => r(-80, -96, 160, 96, f, 4) + r(-88, -50, 176, 16, f, 2) + r(-82, -50, 164, 9, '#fff7e0') + many(26, (i) => l(`M${-76 + i * 6.2}-50v9`, '#000', 0.8, 0.5)) + many(18, (i) => (i % 7 === 2 || i % 7 === 6 ? '' : r(-72 + i * 8.6, -50, 4, 5.5, '#1a1226'))) + r(-26, -86, 52, 26, '#fff7e0', 1) + l('M-20-78H20M-20-72H20M-20-66H12', '#6b5a7a', 1.2, 0.6) + l('M-70-34V0M70-34V0', f, 7) + e(0, -4, 10, 3, '#d9a03a') + l('M-74-88H-34M34-88H74', '#fff', 1.6, 0.25);
export const swing = (h: number, s = '#d9c09a') => l(`M-18 0V${-h}M18 0V${-h}`, s, 2.6) + r(-24, -3, 48, 7, '#8a5a34', 2);
export const mailbox = (f = '#e4405a') => l('M0 0V-52', '#6b4530', 7) + p('M-26-52V-76Q-26-90-12-90H24Q34-90 34-76V-52Z', f) + p('M-26-52V-76Q-26-90-12-90Q2-90 2-76V-52Z', '#000', 0.2) + r(-20, -74, 14, 3, '#2a1c28') + l('M22-80v-18h12', '#ffd34e', 4);
export const net = (w: number, h: number, f = '#e9dcc0') => flat(many(9, (i) => l(`M${f1(-w / 2 + (i * w) / 8)} 0Q${f1((-w / 2 + (i * w) / 8) * 1.1)} ${f1(h * 0.6)} ${f1((-w / 2 + (i * w) / 8) * 0.3)} ${h}`, f, 1.6, 0.8)) + many(7, (i) => { const t = (i + 0.5) / 7; const q = (w / 2) * (1.06 - t * t * 0.75); return l(`M${f1(-q)} ${f1(h * t)}Q0 ${f1(h * t + 14)} ${f1(q)} ${f1(h * t)}`, f, 1.6, 0.8); }));
export const rowboat = (f = '#8a4a34') => p('M-60-14Q0-4 60-16Q52 14 30 16H-32Q-54 12-60-14Z', f) + l('M-54-6Q0 4 54-8M-46 4Q0 12 44 2', '#000', 1.6, 0.3);
export const statue = (f = '#c4c2c8') => r(-34, -18, 68, 18, f, 2) + r(-28, -28, 56, 12, f, 2) + p('M-22-28Q-26-80-14-104Q0-112 14-104Q26-80 22-28Z', f) + c(0, -124, 16, f) + l('M-16-98Q-34-80-24-60M16-98L40-120', f, 9) + l('M-12-92Q-6-60-14-34M2-96Q8-62 2-32M14-88Q12-60 16-36', '#000', 2, 0.2) + l('M-13-130Q0-146 14-128', '#000', 2, 0.25);
export const wheelKey = (f = '#d9a03a') => r(-4, -4, 24, 8, f, 2) + `<g fill="none" stroke="${f}" stroke-width="6"><ellipse cx="32" cy="-11" rx="11" ry="9"/><ellipse cx="32" cy="11" rx="11" ry="9"/></g>`;
export const match = (h: number, lit = false) => r(-3, -h, 6, h, '#e0bf8a') + (lit ? p(`M0 ${-h - 36}Q15 ${-h - 14} 7 ${-h}Q0 ${-h + 7}-7 ${-h}Q-15 ${-h - 14} 0 ${-h - 36}Z`, '#ff8a2e') + p(`M0 ${-h - 20}Q7 ${-h - 8} 0 ${-h + 1}Q-7 ${-h - 8} 0 ${-h - 20}Z`, '#fff3a8') : e(0, -h, 5.5, 8, '#c9364e'));
export const cherub = (coatF: string, w = '#fff') => at(-4, -56, 0.9, wing(w), 0, -1) + at(4, -56, 0.9, wing(w)) + person(coatF, { dress: true });
export const mug = (f = '#fff7e0') => l('M10-14q10 0 9 8q-1 6-9 5', f, 3) + r(-11, -20, 22, 20, f, 4) + l('M-4-24q-4-6 0-10M4-24q-4-6 0-10', '#fff', 1.8, 0.7);
export const readBook = (s: number, f = '#a34a5a') => at(0, 0, s, book(f));
export const music = (x: number, y: number, count: number, f = '#fff') => many(count, (i) => at(x + i * 26, y - Math.sin(i * 1.1) * 22 - i * 10, 0.8 - i * 0.05, note(f)));
export const shade = (body: string, o = 0.45) => faint(o, body);
export { fade, candle, flower };
