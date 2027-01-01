'use client';

/** What both games' screens share: pictures, timer, lobby top, scoreboard, podium and the room frame. */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import type { Ack, GameId, PublicPlayer, RoomState } from '@/lib/types';
import { FACES } from '@/lib/faces';
import { loadImage, winnerText } from './summary';
import { isMuted, setMuted, sfx } from './sound';

/** The phone is set to show less motion: skip the animations. */
export const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The games on the first page. */
export const GAMES: Record<GameId, { name: string; emoji: string; tagline: string; about: string; players: string }> = {
  jurgun: { name: 'รู้จักเพื่อน', emoji: '🫶', tagline: 'หลอกให้เนียน ทายให้โดน', about: 'แต่งคำตอบหลอก ทายใจ และแซวเพื่อน มีให้เลือก 17 โหมด', players: '2–12 คน' },
  spy: { name: 'สายลับอยู่ไหน', emoji: '🕵️', tagline: 'ใครกันที่เป็นสายลับ', about: 'ทุกคนรู้ว่าอยู่ที่ไหน ยกเว้นสายลับหนึ่งคน ถามกันให้ดีแล้วจับให้ได้', players: '3–12 คน' },
  dream: { name: 'ใบ้ฝัน', emoji: '🌙', tagline: 'ใบ้ให้พอดี ทายให้โดนใจ', about: 'ใบ้จากภาพชวนฝัน แล้วหาให้เจอว่าใบไหนของคนใบ้ มี 300 ภาพ', players: '3–12 คน' },
  word: { name: 'คำต้องห้าม', emoji: '🙊', tagline: 'คุยได้ทุกเรื่อง ยกเว้นคำนั้น', about: 'เพื่อนเห็นคำต้องห้ามของคุณ แต่คุณไม่เห็น คุยกันยังไงไม่ให้หลุดปาก', players: '3–12 คน' },
  tea: { name: 'ชาเย็น', emoji: '🧋', tagline: 'ใบ้ยังไงก็ได้ ให้พูดคำนั้น', about: 'คนทายหนึ่งคนไม่เห็นคำ เพื่อนที่เหลือช่วยกันใบ้ให้พูดออกมาทันเวลา', players: '2–12 คน' },
};

export type Send = (event: string, payload?: unknown) => Promise<Ack>;

export type ChangePhoto = (photo?: string) => Promise<void>;

/** Crop to a centred square and shrink, so a phone photo becomes a few kilobytes. */
async function toPhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const size = 256;
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
    return canvas.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function PhotoPicker({ photo, onPhoto }: { photo?: string; onPhoto: ChangePhoto }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [faces, setFaces] = useState(false);
  const isFace = !!photo && FACES.includes(photo);
  const isPhoto = !!photo && !isFace;

  const pick = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    setProblem('');
    setFaces(false);
    try {
      await onPhoto(await toPhoto(file));
    } catch {
      setProblem('เปิดรูปนี้ไม่ได้ ลองรูปอื่นนะ');
    }
    setBusy(false);
  };

  return (
    <div className="stack">
    <div className="photo-picker">
      <button type="button" className={`photo-circle ${photo ? 'set' : ''}`} aria-label={isPhoto ? 'เปลี่ยนรูป' : 'อัปโหลดรูป'} disabled={busy} onClick={() => input.current?.click()}>
        {isPhoto ? <img src={photo} alt="รูปของคุณ" /> : isFace ? <span className="photo-face">{photo}</span> : '📷'}
      </button>
      <div className="stack grow" style={{ gap: 6 }}>
        <button type="button" className="secondary photo-button" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? 'กำลังใส่รูป…' : isPhoto ? '📷 เปลี่ยนรูป' : '📷 อัปโหลดรูป'}
        </button>
        <button type="button" className="secondary photo-button" aria-expanded={faces} disabled={busy} onClick={() => setFaces(!faces)}>
          {isFace ? '😀 เปลี่ยนอีโมจิ' : '😀 เลือกอีโมจิ'}
        </button>
        {photo
          ? <button type="button" className="ghost photo-button" disabled={busy} onClick={() => onPhoto(undefined)}>{isFace ? 'ลบอีโมจิ' : 'ลบรูป'}</button>
          : <span className="muted small center">ไม่ใส่ก็ได้</span>}
        {problem && <span className="small">{problem}</span>}
      </div>
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
    </div>
    {faces && (
      <div className="faces">
        {FACES.map((f) => (
          <button key={f} type="button" className={`face ${photo === f ? 'on' : ''}`} aria-pressed={photo === f} onClick={() => { setProblem(''); setFaces(false); onPhoto(f); }}>{f}</button>
        ))}
      </div>
    )}
    </div>
  );
}

export function Profile({ me, photo, onPhoto, onClose }: { me: PublicPlayer; photo?: string; onPhoto: ChangePhoto; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="sheet-back" onClick={onClose}>
      <div className="sheet stack" role="dialog" aria-modal="true" aria-label="โปรไฟล์ของคุณ" onClick={(e) => e.stopPropagation()}>
        <h2 style={{ margin: 0 }}>โปรไฟล์ของคุณ</h2>
        <div className="sheet-name"><b className="name-tag" style={{ borderColor: me.color }}>{me.name}</b></div>
        <PhotoPicker photo={photo} onPhoto={onPhoto} />
        <button className="block" onClick={onClose}>เสร็จแล้ว</button>
      </div>
    </div>
  );
}

export function MuteButton() {
  const [muted, setM] = useState(false);
  useEffect(() => setM(isMuted()), []);
  return (
    <button
      className="pill mute"
      aria-label={muted ? 'เปิดเสียง' : 'ปิดเสียง'}
      onClick={() => {
        setMuted(!muted);
        setM(!muted);
        if (muted) setTimeout(() => sfx.pop(), 50);
      }}
    >
      {muted ? '🔇' : '🔊'}
    </button>
  );
}

export function confirmLeave(onLeave: () => void) {
  if (window.confirm('ออกจากเกมนี้ไหม? คะแนนของคุณจะหายไป')) onLeave();
}

export function Avatar({ p }: { p: PublicPlayer }) {
  if (p.photo) return <img className="avatar photo" src={p.photo} alt="" style={{ borderColor: p.color }} />;
  if (p.face) return <span className="avatar" style={{ background: p.color }}><span className="face-mark">{p.face}</span></span>;
  return <span className="avatar" style={{ background: p.color }}>{p.name.slice(0, 1).toUpperCase()}</span>;
}

function useCountdown(deadline: number | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!deadline) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [deadline]);
  return deadline ? Math.max(0, deadline - now) : 0;
}

/** Whose turn it is now and whose turns follow, looping through everyone. Stays in place for the whole turn. */
export function TurnLoop({ state, nowId, nowName, over, label = 'ตอนนี้ตา' }: {
  state: RoomState;
  nowId?: string;
  /** shown if that player has left */
  nowName?: string;
  /** the turn is finished: the next one is about to start */
  over: boolean;
  label?: string;
}) {
  if (!state.upNext) return null;
  const find = (id?: string) => state.players.find((p) => p.id === id);
  const nameOf = (p: PublicPlayer) => (p.id === state.you ? 'คุณ' : p.name);
  const now = find(nowId);
  const coming = state.upNext.map(find).filter((p): p is PublicPlayer => !!p);
  return (
    <section className="turns" aria-label="ลำดับตา">
      <div className="turns-head" aria-live="polite">
        <span>{over ? 'จบตา' : label} <b className={over ? '' : 'turns-now'}>{now ? nameOf(now) : nowName ?? '?'}</b></span>
        <span>{coming[0] ? <>ต่อไปตา <b>{nameOf(coming[0])}</b></> : 'ตาสุดท้ายแล้ว'}</span>
      </div>
      <ol className="turns-row" key={state.round}>
        {[now, ...coming].map((p, i) => p && (
          <li key={i} className={`turn ${i === 0 ? (over ? 'past' : 'now') : i === 1 ? 'next' : ''}`}>
            <Avatar p={p} />
            <span className="turn-name">{nameOf(p)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function Timer({ deadline, total }: { deadline: number | null; total: number }) {
  const left = useCountdown(deadline);
  const sec = Math.ceil(left / 1000);
  const lastSec = useRef<number | null>(null);
  useEffect(() => {
    if (!deadline) return;
    if (lastSec.current !== null && sec !== lastSec.current) {
      if (sec === 0) sfx.timeUp();
      else if (sec <= 10) sfx.tick(sec <= 3);
    }
    lastSec.current = sec;
  }, [sec, deadline]);
  if (!deadline) return null;
  return (
    <div className="row">
      <div className="timer grow"><div style={{ width: `${(left / total) * 100}%` }} /></div>
      <span className={`small ${sec <= 10 ? 'urgent' : 'muted'}`} style={{ width: 44, textAlign: 'right' }}>{sec > 90 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}` : `${sec} วิ`}</span>
    </div>
  );
}

export function Waiting({ players, done, label, only }: { players: PublicPlayer[]; done: (p: PublicPlayer) => boolean; label: string; only?: string[] }) {
  const active = players.filter((p) => p.connected && (!only || only.includes(p.id)));
  const count = active.filter(done).length;
  return (
    <div className="card">
      <div className="small muted" style={{ marginBottom: 8 }}>{count}/{active.length} {label}</div>
      <div className="players">
        {active.map((p) => (
          <span key={p.id} className="player-chip">
            <Avatar p={p} /> {p.name} {done(p) ? <span className="check">✓</span> : <span className="muted">…</span>}
          </span>
        ))}
      </div>
    </div>
  );
}

export function Stepper({ label, value, min, max, disabled, onChange }: {
  label: string;
  value: number;
  min: number;
  max: number;
  disabled: boolean;
  onChange: (n: number) => void;
}) {
  return (
    <div className="row" style={{ justifyContent: 'space-between' }}>
      <b>{label}</b>
      <div className="stepper">
        <button className="secondary" aria-label={`ลด${label}`} disabled={disabled || value <= min} onClick={() => onChange(value - 1)}>−</button>
        <b>{value}</b>
        <button className="secondary" aria-label={`เพิ่ม${label}`} disabled={disabled || value >= max} onClick={() => onChange(value + 1)}>+</button>
      </div>
    </div>
  );
}

/** +500, −1000 */
export const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);

export function ScoreList({ state }: { state: RoomState }) {
  const sorted = [...state.players].sort((a, b) => b.score - a.score);
  return (
    <div className="scores">
      {sorted.map((p, i) => (
        <div key={p.id} className={`score-row ${p.id === state.you ? 'me' : ''}`}>
          <span className="rank">{i + 1}</span>
          <Avatar p={p} />
          <span className="grow">{p.name}</span>
          <span className="pts">
            {p.score}
            {!!state.gained?.[p.id] && <span className={`gain ${state.gained[p.id] < 0 ? 'loss' : ''}`}>{signed(state.gained[p.id])}</span>}
          </span>
        </div>
      ))}
    </div>
  );
}

const COUNT_DELAY = 700; // show the old totals first
const COUNT_MS = 1600; // points pour in
const RANK_DELAY = 350; // short pause, then rows slide to their new places
const SLIDE_MS = 800;

/** Kahoot-style scoreboard: count up from the old totals, then slide rows into the new ranking. */
export function AnimatedScores({ state }: { state: RoomState }) {
  const gained = state.gained ?? {};
  const [progress, setProgress] = useState(0);
  const [ranked, setRanked] = useState(false);
  const rows = useRef(new Map<string, HTMLDivElement>());
  const tops = useRef(new Map<string, number>());

  useEffect(() => {
    if (calm() || !Object.values(gained).some(Boolean)) {
      setProgress(1);
      setRanked(true);
      return;
    }
    setProgress(0);
    setRanked(false);
    const start = performance.now() + COUNT_DELAY;
    let frame = 0;
    let lastTick = 0;
    let slide: ReturnType<typeof setTimeout> | undefined;
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / COUNT_MS));
      setProgress(1 - (1 - t) ** 3);
      if (t > 0 && t < 0.8 && now - lastTick > 110) {
        lastTick = now;
        sfx.count(t);
      }
      if (t < 1) frame = requestAnimationFrame(step);
      else slide = setTimeout(() => setRanked(true), RANK_DELAY);
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(slide);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.round]);

  const old = (p: PublicPlayer) => p.score - (gained[p.id] ?? 0);
  const sorted = [...state.players].sort((a, b) => (ranked ? b.score - a.score : old(b) - old(a)));
  const order = sorted.map((p) => p.id).join();

  // the list is already in its new order here: start each moved row at its old place and let it slide
  useLayoutEffect(() => {
    let moved = false;
    for (const [id, el] of rows.current) {
      const top = el.offsetTop;
      const from = tops.current.get(id);
      tops.current.set(id, top);
      if (!ranked || from === undefined || from === top) continue;
      moved = true;
      const up = from > top;
      el.animate(
        [
          { transform: `translateY(${from - top}px)`, zIndex: up ? 2 : 1 },
          { transform: `translateY(${(from - top) / 2}px) scale(${up ? 1.05 : 0.97})`, zIndex: up ? 2 : 1 },
          { transform: 'none', zIndex: up ? 2 : 1 },
        ],
        { duration: SLIDE_MS, easing: 'ease-in-out' },
      );
    }
    if (moved) sfx.slide();
  }, [order, ranked]);

  return (
    <div className={`scores live ${ranked ? '' : 'counting'}`}>
      {sorted.map((p, i) => {
        const gain = gained[p.id] ?? 0;
        return (
          <div
            key={p.id}
            ref={(el) => {
              if (el) rows.current.set(p.id, el);
              else rows.current.delete(p.id);
            }}
            className={`score-row ${p.id === state.you ? 'me' : ''}`}
          >
            <span className="rank">{i + 1}</span>
            <Avatar p={p} />
            <span className="grow">{p.name}</span>
            <span className="pts">
              {gain !== 0 && <span className={`gain ${gain < 0 ? 'loss' : ''}`}>{signed(gain)}</span>}
              <b className="total">{Math.round(old(p) + gain * progress)}</b>
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Paper confetti shot from both sides, for a few seconds. */
export function Confetti() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [over, setOver] = useState(false);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    const scale = Math.min(2, window.devicePixelRatio || 1);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = w * scale;
    canvas.height = h * scale;
    ctx.scale(scale, scale);
    const colors = ['#ffd93d', '#ffffff', '#6bcb77', '#4d96ff', '#ff9f1c', '#c77dff', '#ffafcc'];
    const bits = Array.from({ length: 130 }, (_, i) => {
      const left = i % 2 === 0;
      return {
        x: left ? -10 : w + 10,
        y: h * (0.45 + Math.random() * 0.25),
        vx: (left ? 1 : -1) * w * (0.25 + Math.random() * 0.95),
        vy: -h * (0.55 + Math.random() * 0.75),
        size: 7 + Math.random() * 7,
        spin: Math.random() * 6,
        turn: 4 + Math.random() * 8,
        color: colors[i % colors.length],
      };
    });
    const LAST = 3.2;
    const start = performance.now();
    let prev = start;
    let frame = 0;
    const draw = (now: number) => {
      const age = (now - start) / 1000;
      const dt = Math.min(0.05, Math.max(0, (now - prev) / 1000));
      prev = now;
      if (age > LAST) return setOver(true);
      ctx.clearRect(0, 0, w, h);
      ctx.globalAlpha = Math.min(1, (LAST - age) / 0.6);
      for (const b of bits) {
        b.vx *= 1 - 1.4 * dt;
        b.vy = Math.min(h * 0.45, b.vy + h * 1.5 * dt);
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.spin += b.turn * dt;
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.spin);
        ctx.scale(1, Math.cos(b.spin * 1.7));
        ctx.fillStyle = b.color;
        ctx.fillRect(-b.size / 2, -b.size / 3, b.size, b.size * 0.66);
        ctx.restore();
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);

  return over ? null : <canvas ref={ref} className="confetti" aria-hidden="true" />;
}

/** The room code with its QR, and who is here. */
export function LobbyTop({ state, send, isHost }: { state: RoomState; send: Send; isHost: boolean }) {
  const [qr, setQr] = useState('');
  const [joinUrl, setJoinUrl] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const show = (origin: string) => {
      const url = `${origin}/?room=${state.code}`;
      setJoinUrl(url);
      QRCode.toDataURL(url, { margin: 1, width: 296 }).then(setQr).catch(() => {});
    };
    const local = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(location.hostname);
    if (!local) return show(location.origin);
    // host opened the game on the Mac itself: point phones at the Mac's Wi-Fi address instead
    fetch('/lan-info')
      .then((r) => r.json())
      .then((info: { addresses: string[]; port: number }) => {
        const ip = info.addresses.find((a) => /^(192\.168|10\.|172\.(1[6-9]|2\d|3[01]))/.test(a)) ?? info.addresses[0];
        show(ip ? `http://${ip}:${location.port || info.port}` : location.origin);
      })
      .catch(() => show(location.origin));
  }, [state.code]);

  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: 'มาเล่น Jurgun กัน', url: joinUrl });
      else {
        await navigator.clipboard.writeText(joinUrl);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }
    } catch {}
  };

  // whoever is here when the page opens pops in one after another; later arrivals pop in at once
  const [present] = useState(() => new Set(state.players.map((p) => p.id)));
  const count = useRef(state.players.length);
  useEffect(() => {
    if (state.players.length > count.current) sfx.pop();
    count.current = state.players.length;
  }, [state.players.length]);

  return (
    <>
      <div className="card center">
        <div className="small muted">รหัสห้อง</div>
        <div className="room-code">{state.code}</div>
        <div className="small muted">ให้เพื่อนเปิด <b>{joinUrl.replace(/\/\?room=.*/, '')}</b> แล้วกรอกรหัส หรือสแกน:</div>
        {qr && <img className="qr" src={qr} alt="QR โค้ดสำหรับเข้าห้อง" />}
        <button className="secondary" style={{ marginTop: 12, fontSize: 15 }} onClick={share}>{copied ? 'คัดลอกลิงก์แล้ว!' : 'แชร์ลิงก์ชวนเพื่อน'}</button>
      </div>

      <div className="card">
        <h2>ผู้เล่น ({state.players.length})</h2>
        <div className="players">
          {state.players.map((p, i) => (
            <span key={p.id} className={`player-chip joined ${p.connected ? '' : 'offline'}`} style={{ animationDelay: present.has(p.id) ? `${i * 70}ms` : '0ms' }}>
              <Avatar p={p} /> {p.name}
              {p.id === state.hostId && ' 👑'}
              {isHost && p.id !== state.you && (
                <button className="x" title="นำผู้เล่นออก" onClick={() => send('kick', { playerId: p.id })}>×</button>
              )}
            </span>
          ))}
        </div>
      </div>
    </>
  );
}

/** Third, second, then the winner; what comes after the podium waits until everyone is shown. */
export function Podium({ players, children }: { players: PublicPlayer[]; children: React.ReactNode }) {
  const sorted = [...players].sort((a, b) => b.score - a.score);
  const [first, second, third] = sorted;
  const place = (p: PublicPlayer) => sorted.findIndex((q) => q.score === p.score) + 1;
  // third, then second, then a longer wait before the winner
  const places = [third, second, first].filter(Boolean).length;
  const [shown, setShown] = useState(() => (calm() ? places : 0));
  const done = shown >= places;

  useEffect(() => {
    if (done) return;
    const winnerNext = shown === places - 1;
    const t = setTimeout(() => {
      setShown(shown + 1);
      if (winnerNext) sfx.win();
      else sfx.place(shown);
    }, shown === 0 ? 900 : winnerNext ? 1300 : 900);
    return () => clearTimeout(t);
  }, [shown, places, done]);

  const step = (p: PublicPlayer | undefined, spot: number) =>
    p && (
      <div className={`step p${spot} ${shown > places - spot ? 'shown' : ''}`}>
        <div className="who"><Avatar p={p} /><div>{p.name}</div></div>
        <div className="block">{place(p)}</div>
      </div>
    );

  return (
    <>
      {done && !calm() && <Confetti />}
      <div className="card center" onClick={() => setShown(places)}>
        <div className={`big-emoji ${done ? 'trophy' : ''}`}>🏆</div>
        <h2 key={String(done)} className={done ? 'winner' : ''} style={{ fontSize: 26 }}>{done ? winnerText(players) : 'ผู้ชนะคือ…'}</h2>
        <div className="podium">
          {step(second, 2)}
          {step(first, 1)}
          {step(third, 3)}
        </div>
      </div>
      {done && <div className="page after-podium">{children}</div>}
    </>
  );
}

/** Top bar, profile and footer around every page of a game. */
export function RoomFrame({ state, error, onLeave, connected, photo, onPhoto, children }: {
  state: RoomState;
  error: string;
  onLeave: () => void;
  connected: boolean;
  photo?: string;
  onPhoto: ChangePhoto;
  children: React.ReactNode;
}) {
  const [profile, setProfile] = useState(false);
  const closeProfile = useCallback(() => setProfile(false), []);
  const isHost = state.hostId === state.you;
  const me = state.players.find((p) => p.id === state.you);

  useLayoutEffect(() => {
    window.scrollTo({ top: 0 });
  }, [state.phase, state.round]);

  return (
    <>
      <div className="topbar">
        <h1 className="logo"><img src="/logo-white.png" alt="Jurgun" /></h1>
        <div className="row">
          {state.phase !== 'lobby' && <span className="pill">รอบ {state.round}/{state.totalRounds}</span>}
          <span className="pill">{state.code}</span>
          <MuteButton />
          {me && <button className="profile-button" aria-label="โปรไฟล์ของคุณ" onClick={() => setProfile(true)}><Avatar p={me} /></button>}
        </div>
      </div>
      {profile && me && <Profile me={me} photo={photo} onPhoto={onPhoto} onClose={closeProfile} />}
      {!connected && <div className="error">การเชื่อมต่อหลุด กำลังเชื่อมต่อใหม่…</div>}
      {state.phase === 'lobby' && <h2 className="game-title">{GAMES[state.game].emoji} {GAMES[state.game].name}</h2>}
      {children}
      {error && <div className="error">{error}</div>}
      <div className="footer-actions">
        <div className="center muted small">
          คุณคือ <b className="name-tag" style={{ borderColor: me?.color }}>{me?.name}</b>{isHost && ' (หัวห้อง)'} · {me?.score ?? 0} คะแนน
        </div>
        <button className="ghost" onClick={() => confirmLeave(onLeave)}>ออกจากเกม</button>
      </div>
    </>
  );
}
