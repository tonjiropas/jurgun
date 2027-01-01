import type { Award, ClientState, PublicPlayer } from '@/lib/types';

/** "A" / "A, B" for ties / "A กับ B" for a pair; many tied pairs are only counted. */
export function awardNames(award: Award, players: PublicPlayer[]): string {
  const name = (id: string) => players.find((p) => p.id === id)?.name ?? '?';
  if ((award.id === 'pair' || award.id === 'fans') && award.winners.length > 3) return `เสมอกัน ${award.winners.length} คู่`;
  return award.winners.map((w) => w.map(name).join(' กับ ')).join(', ');
}

/** "A ชนะ!", or everyone who shares the top score. */
export function winnerText(players: PublicPlayer[]): string {
  const top = Math.max(...players.map((p) => p.score));
  const names = players.filter((p) => p.score === top).map((p) => p.name);
  if (names.length > 3) return `เสมอกัน ${names.length} คน!`;
  return names.length > 1 ? `${names.join(', ')} ชนะร่วมกัน!` : `${names[0]} ชนะ!`;
}

const W = 1080;
const PAD = 70;
const FONT = "Sarabun, 'Sukhumvit Set', 'Noto Sans Thai', 'Thonburi', sans-serif";

export function loadImage(src: string) {
  return new Promise<HTMLImageElement>((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = src;
  });
}

/** The end-of-game picture people save or share: winner, titles and scores. */
export async function drawSummary(state: ClientState): Promise<Blob> {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const font = (size: number, weight = 700) => (ctx.font = `${weight} ${size}px ${FONT}`);
  await Promise.all([600, 700, 800].map((w) => document.fonts.load(`${w} 40px Sarabun`, 'กA1'))).catch(() => {});
  const logo = await loadImage('/logo-white.png').catch(() => null);
  const photos = new Map(
    await Promise.all(state.players.map(async (p) => [p.id, p.photo ? await loadImage(p.photo).catch(() => null) : null] as const)),
  );

  /** Break on spaces so long lists of tied names fit. */
  const wrap = (text: string, max: number) => {
    const lines: string[] = [];
    let line = '';
    for (const word of text.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > max) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    return [...lines, line];
  };

  const ranking = [...state.players].sort((a, b) => b.score - a.score);
  const inner = W - PAD * 2;
  font(46, 800);
  const awards = (state.awards ?? []).map((a) => {
    const lines = wrap(awardNames(a, state.players), inner - 190);
    return { ...a, lines, h: 128 + lines.length * 58 };
  });

  const headH = 480;
  const rowH = 76;
  const awardsH = awards.reduce((sum, a) => sum + a.h + 20, 0);
  canvas.width = W;
  canvas.height = headH + awardsH + 20 + ranking.length * rowH + 40 + PAD;

  const bg = ctx.createRadialGradient(W * 0.2, 0, 0, W * 0.2, 0, canvas.height * 1.1);
  bg.addColorStop(0, '#f08bb2');
  bg.addColorStop(0.35, '#de5c8e');
  bg.addColorStop(1, '#8a2350');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, canvas.height);

  const panel = (y: number, h: number) => {
    ctx.fillStyle = 'rgba(110, 20, 60, 0.32)';
    ctx.beginPath();
    ctx.roundRect(PAD, y, inner, h, 32);
    ctx.fill();
  };

  ctx.textAlign = 'center';
  if (logo) {
    const w = 440;
    ctx.drawImage(logo, (W - w) / 2, 50, w, (w * logo.height) / logo.width);
  }
  ctx.fillStyle = '#fff';
  font(84);
  ctx.fillText('🏆', W / 2, 345);
  font(66, 800);
  ctx.fillText(winnerText(state.players), W / 2, 435, inner);

  let y = headH;
  for (const a of awards) {
    panel(y, a.h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    font(76);
    ctx.fillText(a.emoji, PAD + 85, y + a.h / 2 + 26);
    ctx.textAlign = 'left';
    const x = PAD + 160;
    ctx.fillStyle = '#ffe0ec';
    font(34, 700);
    ctx.fillText(a.title, x, y + 54);
    ctx.fillStyle = '#fff';
    font(46, 800);
    a.lines.forEach((l, i) => ctx.fillText(l, x, y + 112 + i * 58, inner - 190));
    ctx.fillStyle = '#ffe0ec';
    font(30, 600);
    ctx.fillText(a.detail, x, y + a.h - 24);
    y += a.h + 20;
  }

  y += 20;
  panel(y, ranking.length * rowH + 20);
  ranking.forEach((p, i) => {
    const mid = y + 10 + i * rowH + rowH / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe0ec';
    font(36, 700);
    ctx.fillText(String(i + 1), PAD + 50, mid + 13);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(PAD + 120, mid, 30, 0, Math.PI * 2);
    ctx.fill();
    const photo = photos.get(p.id);
    if (photo) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(PAD + 120, mid, 27, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(photo, PAD + 93, mid - 27, 54, 54);
      ctx.restore();
    } else if (p.face) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      font(38);
      ctx.fillText(p.face, PAD + 120, mid + 14);
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff';
    font(40, 700);
    ctx.fillText(p.name, PAD + 166, mid + 14, 520);
    ctx.textAlign = 'right';
    ctx.fillText(String(p.score), W - PAD - 40, mid + 14);
  });

  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('no image'))), 'image/png'));
}
