'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import QRCode from 'qrcode';
import type { Ack, ClientState, PublicPlayer, RevealOption } from '@/lib/types';
import { isMuted, setMuted, sfx } from './sound';

const STORE = 'jurgun.session';

interface Saved {
  playerId: string;
  name: string;
  code?: string;
}

// crypto.randomUUID needs a secure context, which phones on plain http://192.168.x.x don't have
function randomId() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function loadSaved(): Saved {
  try {
    const s = JSON.parse(localStorage.getItem(STORE) || '{}');
    if (s.playerId) return s;
  } catch {}
  return { playerId: randomId(), name: '' };
}

function save(s: Saved) {
  localStorage.setItem(STORE, JSON.stringify(s));
}

export default function Jurgun() {
  const socketRef = useRef<Socket | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [state, setState] = useState<ClientState | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState('');
  const [deadline, setDeadline] = useState<number | null>(null);

  useEffect(() => {
    const s = loadSaved();
    const urlCode = new URLSearchParams(location.search).get('room');
    if (urlCode && urlCode.toUpperCase() !== s.code) s.code = undefined;
    save(s);
    setSaved(s);

    const socket = io({ transports: ['websocket', 'polling'] });
    socketRef.current = socket;
    socket.on('connect', () => {
      setConnected(true);
      const cur = loadSaved();
      if (cur.code && cur.name) {
        socket.emit('join', { code: cur.code, name: cur.name, playerId: cur.playerId }, (ack: Ack) => {
          if (!ack.ok) {
            const next = { ...cur, code: undefined };
            save(next);
            setSaved(next);
            setState(null);
          }
        });
      }
    });
    socket.on('disconnect', () => setConnected(false));
    socket.on('state', (st: ClientState) => {
      setState(st);
      setDeadline(st.timeLeft != null ? Date.now() + st.timeLeft : null);
    });
    return () => {
      socket.disconnect();
    };
  }, []);

  const send = useCallback((event: string, payload?: unknown): Promise<Ack> => {
    return new Promise((resolve) => {
      const socket = socketRef.current;
      if (!socket?.connected) return resolve({ ok: false, error: 'ยังไม่ได้เชื่อมต่อ กำลังเชื่อมต่อใหม่…' });
      socket.timeout(8000).emit(event, payload ?? {}, (err: Error | null, ack: Ack) => {
        const result = err ? { ok: false, error: 'เซิร์ฟเวอร์ไม่ตอบ ลองอีกครั้งนะ' } : ack;
        if (!result.ok && result.error) setError(result.error);
        else setError('');
        resolve(result);
      });
    });
  }, []);

  const enterRoom = async (kind: 'create' | 'join', name: string, code?: string) => {
    if (!saved) return;
    const ack = await send(kind, { name, code, playerId: saved.playerId });
    if (ack.ok && ack.code) {
      const next = { ...saved, name, code: ack.code };
      save(next);
      setSaved(next);
      history.replaceState(null, '', `?room=${ack.code}`);
    }
  };

  const leave = async () => {
    await send('leave');
    if (saved) {
      const next = { ...saved, code: undefined };
      save(next);
      setSaved(next);
    }
    setState(null);
    history.replaceState(null, '', '/');
  };

  if (!saved) return <div className="shell" />;

  const inRoom = state && saved.code === state.code;

  return (
    <main className="shell">
      {!inRoom ? (
        <Home saved={saved} connected={connected} error={error} onEnter={enterRoom} />
      ) : (
        <Room state={state} send={send} deadline={deadline} error={error} onLeave={leave} connected={connected} />
      )}
    </main>
  );
}

// ---------------- Home ----------------

function Home({ saved, connected, error, onEnter }: {
  saved: Saved;
  connected: boolean;
  error: string;
  onEnter: (kind: 'create' | 'join', name: string, code?: string) => void;
}) {
  const [name, setName] = useState(saved.name);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const c = new URLSearchParams(location.search).get('room');
    if (c) setCode(c.toUpperCase());
  }, []);

  const go = async (kind: 'create' | 'join') => {
    setBusy(true);
    await onEnter(kind, name.trim(), code.trim());
    setBusy(false);
  };

  return (
    <>
      <h1 className="logo-big"><img src="/logo-white.png" alt="Jurgun" /></h1>
      <p className="tagline">แต่งคำตอบหลอก ตบตาเพื่อน แล้วหาคำตอบจริงให้เจอ</p>
      <div className="card stack">
        <label className="small muted" htmlFor="name">ชื่อของคุณ</label>
        <input id="name" type="text" maxLength={16} value={name} placeholder="เช่น จอมเนียน" onChange={(e) => setName(e.target.value)} autoComplete="off" />
      </div>
      <div className="card stack">
        <h2>เข้าร่วมเกม</h2>
        <input type="text" inputMode="numeric" pattern="[0-9]*" className="code" maxLength={4} value={code} placeholder="รหัส 4 หลัก" onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, ''))} autoComplete="off" />
        <button className="block" disabled={!connected || busy || !name.trim() || code.length !== 4} onClick={() => go('join')}>เข้าห้อง</button>
      </div>
      <div className="card stack">
        <h2>สร้างห้องเกม</h2>
        <p className="muted small" style={{ margin: 0 }}>สร้างห้องแล้วส่งรหัสให้เพื่อน คุณก็เล่นด้วยได้</p>
        <button className="pink block" disabled={!connected || busy || !name.trim()} onClick={() => go('create')}>สร้างห้อง</button>
      </div>
      {error && <div className="error">{error}</div>}
      {!connected && <p className="center muted small">กำลังเชื่อมต่อเซิร์ฟเวอร์…</p>}
      <HowToPlay />
    </>
  );
}

function HowToPlay() {
  return (
    <details className="card small">
      <summary style={{ fontWeight: 800, cursor: 'pointer' }}>วิธีเล่น</summary>
      <ol className="muted" style={{ paddingLeft: 20, lineHeight: 1.6 }}>
        <li>ทุกคนจะเห็นคำถามแปลก ๆ ที่มีช่องว่างเหมือนกัน</li>
        <li>แอบแต่งคำตอบหลอกที่ฟังดูเหมือนจริง</li>
        <li>คำตอบหลอกทั้งหมดจะถูกปนกับคำตอบจริง โหวตข้อที่คิดว่าจริง</li>
        <li>ตอบถูก: <b>+1000</b> เพื่อนหลงเชื่อคำตอบหลอกของคุณ คนละ <b>+500</b></li>
      </ol>
    </details>
  );
}

// ---------------- Room ----------------

type Send = (event: string, payload?: unknown) => Promise<Ack>;

function Room({ state, send, deadline, error, onLeave, connected }: {
  state: ClientState;
  send: Send;
  deadline: number | null;
  error: string;
  onLeave: () => void;
  connected: boolean;
}) {
  const isHost = state.hostId === state.you;
  const byId = useMemo(() => new Map(state.players.map((p) => [p.id, p])), [state.players]);
  const me = byId.get(state.you);
  const amRoundHost =
    state.settings.mode === 'friends' && state.subjectId === state.you && ['answer', 'vote', 'reveal'].includes(state.phase);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [state.phase, state.round]);

  useEffect(() => {
    document.body.classList.toggle('is-round-host', amRoundHost);
    if (amRoundHost && state.phase === 'answer' && !state.myAnswer) navigator.vibrate?.([120, 80, 120]);
  }, [amRoundHost, state.phase, state.round, state.myAnswer]);

  return (
    <>
      <div className="topbar">
        <h1 className="logo"><img src="/logo-white.png" alt="Jurgun" /></h1>
        <div className="row">
          {state.phase !== 'lobby' && <span className="pill">รอบ {state.round}/{state.totalRounds}</span>}
          <span className="pill">{state.code}</span>
          <MuteButton />
        </div>
      </div>
      {!connected && <div className="error">การเชื่อมต่อหลุด กำลังเชื่อมต่อใหม่…</div>}
      {amRoundHost && (
        <div className="host-banner">
          <div className="host-banner-crown">👑</div>
          <div>
            <div className="host-banner-title">ตานี้คุณคือ HOST!</div>
            <div className="host-banner-sub">
              {state.phase === 'answer'
                ? state.myAnswer ? 'ส่งคำตอบจริงแล้ว รอเพื่อน ๆ แต่งคำตอบหลอก' : 'พิมพ์คำตอบจริงของคุณด้านล่าง'
                : state.phase === 'vote'
                  ? 'ตานี้คุณไม่ต้องโหวต รอดูว่าใครรู้จักคุณดีที่สุด'
                  : 'มาดูกันว่าใครทายคุณถูก'}
            </div>
          </div>
        </div>
      )}

      {state.phase === 'lobby' && <Lobby state={state} send={send} isHost={isHost} />}
      {state.phase === 'answer' && <AnswerPhase state={state} send={send} deadline={deadline} isHost={isHost} />}
      {state.phase === 'vote' && <VotePhase state={state} send={send} deadline={deadline} isHost={isHost} />}
      {state.phase === 'reveal' && <Reveal state={state} byId={byId} send={send} isHost={isHost} />}
      {state.phase === 'scores' && <Scores state={state} send={send} isHost={isHost} />}
      {state.phase === 'final' && <Final state={state} send={send} isHost={isHost} />}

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

function MuteButton() {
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

function confirmLeave(onLeave: () => void) {
  if (window.confirm('ออกจากเกมนี้ไหม? คะแนนของคุณจะหายไป')) onLeave();
}

function Avatar({ p }: { p: PublicPlayer }) {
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

function Timer({ deadline, total }: { deadline: number | null; total: number }) {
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
      <span className={`small ${sec <= 10 ? 'urgent' : 'muted'}`} style={{ width: 44, textAlign: 'right' }}>{sec} วิ</span>
    </div>
  );
}

function Prompt({ state }: { state: ClientState }) {
  const subject = state.players.find((p) => p.id === state.subjectId);
  const parts = (state.prompt ?? '').split('___');
  return (
    <div>
      {state.pic && <div className="question-pic" aria-hidden="true">{state.pic}</div>}
      {state.deckName && <div className="deck-label">{state.deckName}</div>}
      {state.settings.mode === 'friends' && state.subjectId && (
        <div className="subject-line">Host ตานี้: <b className="name-tag" style={{ borderColor: subject?.color }}>{subject?.name ?? '?'}</b>{state.subjectId === state.you && ' (คุณ)'}</div>
      )}
      <p className="prompt">
        {state.settings.mode === 'friends' && `${state.round}. `}
        {parts.map((part, i) => (
          <span key={i}>
            {part}
            {i < parts.length - 1 && <span className="blank">_____</span>}
          </span>
        ))}
      </p>
    </div>
  );
}

function Waiting({ players, done, label, only }: { players: PublicPlayer[]; done: (p: PublicPlayer) => boolean; label: string; only?: string[] }) {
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

// ---------------- Lobby ----------------

function Lobby({ state, send, isHost }: { state: ClientState; send: Send; isHost: boolean }) {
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

  const toggleDeck = (id: string) => {
    const on = state.settings.decks.includes(id);
    const decks = on ? state.settings.decks.filter((d) => d !== id) : [...state.settings.decks, id];
    send('settings', { decks });
  };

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

  const active = state.players.filter((p) => p.connected).length;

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
          {state.players.map((p) => (
            <span key={p.id} className={`player-chip ${p.connected ? '' : 'offline'}`}>
              <Avatar p={p} /> {p.name}
              {p.id === state.hostId && ' 👑'}
              {isHost && p.id !== state.you && (
                <button className="x" title="นำผู้เล่นออก" onClick={() => send('kick', { playerId: p.id })}>×</button>
              )}
            </span>
          ))}
        </div>
      </div>

      <div className="card">
        <h2>โหมดเกม</h2>
        <div className="mode-toggle">
          <button className={state.settings.mode === 'classic' ? 'on' : ''} disabled={!isHost} onClick={() => send('settings', { mode: 'classic' })}>🎭 คลาสสิก</button>
          <button className={state.settings.mode === 'friends' ? 'on' : ''} disabled={!isHost} onClick={() => send('settings', { mode: 'friends' })}>🫶 รู้จักเพื่อน</button>
        </div>
        <p className="muted small" style={{ marginBottom: 0 }}>
          {state.settings.mode === 'classic'
            ? 'ทุกคนแต่งคำตอบหลอกให้คำถามความรู้แปลก ๆ แล้วทายว่าข้อไหนจริง'
            : 'ผลัดกันเป็น host ทีละคน host ตอบคำถามเกี่ยวกับตัวเองตามจริง คนอื่นแต่งคำตอบหลอก (มีบอทช่วยหลอกอีกข้อ) แล้วทายว่าข้อไหนคือคำตอบของ host'}
        </p>
      </div>

      {state.settings.mode === 'friends' ? (
      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <b>จำนวนตาต่อคน</b>
          <div className="stepper">
            <button className="secondary" disabled={!isHost || state.settings.turns <= 1} onClick={() => send('settings', { turns: state.settings.turns - 1 })}>−</button>
            <b>{state.settings.turns}</b>
            <button className="secondary" disabled={!isHost || state.settings.turns >= 5} onClick={() => send('settings', { turns: state.settings.turns + 1 })}>+</button>
          </div>
        </div>
        <p className="muted small" style={{ marginBottom: 0 }}>
          {active} คน × {state.settings.turns} ตา = <b>{active * state.settings.turns} ตา</b> · เริ่มจาก {state.players.find((p) => p.connected)?.name} แล้ววนตามลำดับที่เข้าห้อง
        </p>
      </div>
      ) : (
      <div className="card">
        <h2>ชุดคำถาม</h2>
        <div className="decks">
          {state.decks.map((d) => {
            const on = state.settings.decks.includes(d.id);
            return (
              <button key={d.id} className={`deck ${on ? 'on' : ''}`} disabled={!isHost} onClick={() => toggleDeck(d.id)}>
                <span className="emoji">{d.emoji}</span>
                <span className="grow">
                  {d.name} <span className="muted small">· {d.count}</span>
                  <div className="desc">{d.description}</div>
                </span>
                <span>{on ? '✅' : '⬜️'}</span>
              </button>
            );
          })}
        </div>
        <div className="row" style={{ marginTop: 14, justifyContent: 'space-between' }}>
          <b>จำนวนรอบ</b>
          <div className="stepper">
            <button className="secondary" disabled={!isHost || state.settings.rounds <= 1} onClick={() => send('settings', { rounds: state.settings.rounds - 1 })}>−</button>
            <b>{state.settings.rounds}</b>
            <button className="secondary" disabled={!isHost || state.settings.rounds >= 20} onClick={() => send('settings', { rounds: state.settings.rounds + 1 })}>+</button>
          </div>
        </div>
      </div>
      )}

      {isHost ? (
        <button className="pink block" disabled={active < 2} onClick={() => send('start')}>
          {active < 2 ? 'รอผู้เล่น…' : `เริ่มเกม (${active} คน)`}
        </button>
      ) : (
        <p className="center muted">รอหัวห้องเริ่มเกม…</p>
      )}
      <HowToPlay />
    </>
  );
}

// ---------------- Answer ----------------

function AnswerPhase({ state, send, deadline, isHost }: { state: ClientState; send: Send; deadline: number | null; isHost: boolean }) {
  const [text, setText] = useState('');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const submitted = !!state.myAnswer && !editing;
  const friends = state.settings.mode === 'friends';
  const isSubject = friends && state.subjectId === state.you;
  const subject = state.players.find((p) => p.id === state.subjectId);
  const subjectDone = !!subject?.submitted;

  useEffect(() => {
    setText('');
    setEditing(false);
  }, [state.round]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const ack = await send('answer', { text });
    setBusy(false);
    if (ack.ok) setEditing(false);
  };

  return (
    <>
      <Timer deadline={deadline} total={90_000} />
      {friends && !deadline && !subjectDone && <div className="center muted small">หมดเวลาแล้ว รอ {subject?.name} พิมพ์คำตอบจริง…</div>}
      <div className="card"><Prompt state={state} /></div>
      {submitted ? (
        <div className="card center stack">
          <div className="big-emoji">{isSubject ? '🙋' : '🤫'}</div>
          <div>{isSubject ? 'คำตอบจริงของคุณ' : 'คำตอบหลอกของคุณ'}: <b>“{state.myAnswer}”</b></div>
          <button className="ghost" onClick={() => { setText(state.myAnswer ?? ''); setEditing(true); }}>แก้ไข</button>
        </div>
      ) : (
        <form className="card stack" onSubmit={submit}>
          <label className="small muted" htmlFor="fake">
            {isSubject
              ? 'คุณคือ host ตานี้ ตอบตามจริงเลย เพื่อน ๆ ต้องทายให้ถูกว่าข้อไหนคือคำตอบของคุณ'
              : friends
                ? `แต่งคำตอบที่ฟังดูเหมือน ${subject?.name ?? 'host'} ตอบเอง เพื่อหลอกเพื่อน ๆ`
                : 'แต่งคำตอบหลอกให้ฟังดูเหมือนจริง'}
          </label>
          <input id="fake" type="text" maxLength={60} value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" autoFocus={!isSubject} />
          <button className="block" disabled={busy || !text.trim()}>ส่งคำตอบ</button>
        </form>
      )}
      <Waiting players={state.players} done={(p) => p.submitted} label="คนส่งคำตอบแล้ว" />
      {isHost && (
        <button className="secondary" onClick={() => send('advance')}>
          {friends && !subjectDone ? 'ข้ามคำถามนี้' : 'ข้ามไปโหวต'}
        </button>
      )}
    </>
  );
}

// ---------------- Vote ----------------

function VotePhase({ state, send, deadline, isHost }: { state: ClientState; send: Send; deadline: number | null; isHost: boolean }) {
  const canVote = !state.voters || state.voters.includes(state.you);
  return (
    <>
      <Timer deadline={deadline} total={45_000} />
      <div className="card"><Prompt state={state} /></div>
      <div className="small muted center">
        {!canVote
          ? state.subjectId === state.you
            ? 'คุณคือ host ตานี้ รอดูว่าเพื่อน ๆ จะทายถูกไหม'
            : 'คุณตอบตรงกับ host เป๊ะ! ได้ +1000 ไปเลย'
          : state.myVote
            ? 'โหวตแล้ว ยังเปลี่ยนใจได้นะ'
            : state.settings.mode === 'friends'
              ? `ข้อไหนคือคำตอบของ ${state.players.find((p) => p.id === state.subjectId)?.name}?`
              : 'ข้อไหนคือคำตอบจริง?'}
      </div>
      <div className="stack">
        {state.options?.map((o) => (
          <button
            key={o.id}
            className={`option ${o.mine ? 'mine' : ''} ${state.myVote === o.id ? 'picked' : ''}`}
            disabled={o.mine || !canVote}
            onClick={() => send('vote', { optionId: o.id })}
          >
            {o.text} {o.mine && <span className="small">(ของคุณ)</span>}
          </button>
        ))}
      </div>
      <Waiting players={state.players} done={(p) => p.voted} label="คนโหวตแล้ว" only={state.voters} />
      {isHost && <button className="secondary" onClick={() => send('advance')}>เฉลยเลย</button>}
    </>
  );
}

// ---------------- Reveal ----------------

function Reveal({ state, byId, send, isHost }: { state: ClientState; byId: Map<string, PublicPlayer>; send: Send; isHost: boolean }) {
  const names = (ids: string[]) => ids.map((id) => (id === 'bot' ? '🤖 บอท' : byId.get(id)?.name ?? 'ใครสักคน')).join(', ');
  const friends = state.settings.mode === 'friends';
  const isSubject = friends && state.subjectId === state.you;
  const matched = state.matched ?? [];
  const iMatched = matched.includes(state.you);
  const truth = state.reveal?.find((r) => r.isTruth);
  const gotIt = truth && state.myVote === truth.id;
  const fooledBy = state.reveal?.find((r) => r.id === state.myVote && !r.isTruth);
  const myGain = state.gained?.[state.you] ?? 0;
  const items = state.reveal ?? [];
  const stepDelay = 0.9;

  // play a sound as each answer pops in, then the personal result
  useEffect(() => {
    const timers = items.map((r, i) => setTimeout(() => (r.isTruth ? sfx.revealTruth() : sfx.revealFake()), i * stepDelay * 1000 + 150));
    timers.push(
      setTimeout(() => {
        if (isSubject || iMatched || gotIt) sfx.win();
        else if (fooledBy) sfx.lose();
      }, items.length * stepDelay * 1000 + 300),
    );
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.round]);

  return (
    <>
      <div className="card"><Prompt state={state} /></div>
      <div className="stack">
        {items.map((r, i) => (
          <div key={r.id} className={`reveal-item ${r.isTruth ? 'truth' : ''}`} style={{ animationDelay: `${i * stepDelay}s` }}>
            <div className="answer">{r.text}</div>
            <Reactions option={r} send={send} canReact={!(r.authors.includes(state.you) || (r.isTruth && isSubject))} />
            <div className="meta">
              {r.isTruth ? <span className="tag truth">{friends ? `คำตอบจริงของ ${names([state.subjectId ?? ''])}` : 'คำตอบจริง'}</span> : <span className="tag lie">หลอกโดย {names(r.authors) || '?'}</span>}
              {r.voters.length > 0 ? <span>คนที่เลือก: {names(r.voters)}</span> : <span>ไม่มีใครเลือก</span>}
            </div>
          </div>
        ))}
      </div>
      <div className="card center reveal-item" style={{ animationDelay: `${items.length * stepDelay}s` }}>
        {matched.length > 0 && <div className="small muted" style={{ marginBottom: 8 }}>ตอบตรงกับ host เป๊ะ: {names(matched)} (+1000)</div>}
        <div className="big-emoji">{isSubject ? '🙋' : iMatched || gotIt ? '🎯' : fooledBy ? '🙈' : '🤷'}</div>
        <div style={{ fontWeight: 800, fontSize: 20 }}>
          {isSubject
            ? `เพื่อนทายถูก ${truth?.voters.length ?? 0} คน`
            : iMatched
              ? 'คุณตอบตรงกับ host เป๊ะ!'
              : gotIt
                ? 'คุณเจอคำตอบจริง!'
                : fooledBy
                  ? `โดน ${names(fooledBy.authors)} หลอกซะแล้ว!`
                  : 'คุณไม่ได้โหวต'}
        </div>
        <div className="muted">+{myGain} คะแนนในรอบนี้</div>
      </div>
      {isHost ? (
        <button className="block" onClick={() => send('advance')}>{state.round >= state.totalRounds ? 'ดูผลสุดท้าย' : 'ดูคะแนน'}</button>
      ) : (
        <p className="center muted small">รอหัวห้องไปต่อ…</p>
      )}
    </>
  );
}

function Reactions({ option, send, canReact }: { option: RevealOption; send: Send; canReact: boolean }) {
  const [floats, setFloats] = useState<{ id: number; emoji: string; x: number }[]>([]);
  const prev = useRef<Record<string, number> | null>(null);

  // float an emoji up whenever its count goes up (from anyone)
  useEffect(() => {
    const now = Object.fromEntries(option.reactions.map((r) => [r.emoji, r.count]));
    if (prev.current) {
      for (const r of option.reactions) {
        if (r.count > (prev.current[r.emoji] ?? 0)) {
          const id = Math.random();
          setFloats((f) => [...f, { id, emoji: r.emoji, x: 10 + Math.random() * 80 }]);
          setTimeout(() => setFloats((f) => f.filter((x) => x.id !== id)), 1400);
          sfx.pop();
        }
      }
    }
    prev.current = now;
  }, [option.reactions]);

  return (
    <div className="reactions">
      {option.reactions.map((r) => (
        <button
          key={r.emoji}
          className={`react ${r.mine ? 'on' : ''} ${r.count ? 'has' : ''}`}
          disabled={!canReact}
          onClick={() => send('react', { optionId: option.id, emoji: r.emoji })}
        >
          {r.emoji}
          {r.count > 0 && <span>{r.count}</span>}
        </button>
      ))}
      {floats.map((f) => (
        <span key={f.id} className="float-emoji" style={{ left: `${f.x}%` }}>{f.emoji}</span>
      ))}
    </div>
  );
}

// ---------------- Scores ----------------

function ScoreList({ state }: { state: ClientState }) {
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
            {(state.gained?.[p.id] ?? 0) > 0 && <span className="gain">+{state.gained![p.id]}</span>}
          </span>
        </div>
      ))}
    </div>
  );
}

function Scores({ state, send, isHost }: { state: ClientState; send: Send; isHost: boolean }) {
  return (
    <>
      <div className="card">
        <h2>ตารางคะแนน</h2>
        <ScoreList state={state} />
      </div>
      {isHost ? (
        <button className="pink block" onClick={() => send('advance')}>คำถามถัดไป</button>
      ) : (
        <p className="center muted small">คำถามถัดไปจะมาเมื่อหัวห้องพร้อม…</p>
      )}
    </>
  );
}

function Final({ state, send, isHost }: { state: ClientState; send: Send; isHost: boolean }) {
  const sorted = [...state.players].sort((a, b) => b.score - a.score);
  const [first, second, third] = sorted;
  return (
    <>
      <div className="card center">
        <div className="big-emoji">🏆</div>
        <h2 style={{ fontSize: 26 }}>{first?.name} ชนะ!</h2>
        <div className="podium">
          {second && <div className="step p2"><div>{second.name}</div><div className="block">2</div></div>}
          {first && <div className="step p1"><div>{first.name}</div><div className="block">1</div></div>}
          {third && <div className="step p3"><div>{third.name}</div><div className="block">3</div></div>}
        </div>
      </div>
      <div className="card"><ScoreList state={{ ...state, gained: {} }} /></div>
      {isHost ? (
        <button className="pink block" onClick={() => send('advance')}>เล่นอีกรอบ</button>
      ) : (
        <p className="center muted small">รอหัวห้องเริ่มเกมใหม่…</p>
      )}
    </>
  );
}
