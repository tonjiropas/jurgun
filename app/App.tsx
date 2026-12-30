'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { io, type Socket } from 'socket.io-client';
import type { Ack, GameId, RoomState } from '@/lib/types';
import { DreamHowToPlay, DreamRoomView } from './Dream';
import { HowToPlay, JurgunRoom } from './Jurgun';
import { SpyHowToPlay, SpyRoomView } from './Spy';
import { TeaHowToPlay, TeaRoomView } from './Tea';
import { WordHowToPlay, WordRoomView } from './Word';
import { calm, GAMES, PhotoPicker, RoomFrame, type ChangePhoto } from './shared';

const STORE = 'jurgun.session';

interface Saved {
  playerId: string;
  name: string;
  code?: string;
  /** profile picture: a small JPEG data URL, or an emoji from FACES */
  photo?: string;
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

/** What to show before a room: the game picker, one game's page, or the page for people with a room code. */
type Page = 'pick' | 'join' | GameId;

function pageFromUrl(): Page {
  const q = new URLSearchParams(location.search);
  const game = q.get('game');
  if (game && Object.hasOwn(GAMES, game)) return game as GameId;
  return q.has('room') || q.has('join') ? 'join' : 'pick';
}

const PAGE_URL: Record<Page, string> = { pick: '/', join: '/?join', jurgun: '/?game=jurgun', spy: '/?game=spy', dream: '/?game=dream', word: '/?game=word', tea: '/?game=tea' };

export default function App() {
  const latest = useRef<RoomState | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [state, setState] = useState<RoomState | null>(null);
  const [connected, setConnected] = useState(false);
  const [page, setPage] = useState<Page>('pick');
  const [error, setError] = useState('');
  const [deadline, setDeadline] = useState<number | null>(null);

  useEffect(() => {
    const s = loadSaved();
    const urlCode = new URLSearchParams(location.search).get('room');
    if (urlCode && urlCode.toUpperCase() !== s.code) s.code = undefined;
    save(s);
    setSaved(s);
    setPage(pageFromUrl());
    // the phone's back button goes from a game's page to the picker
    const onBack = () => setPage(pageFromUrl());
    window.addEventListener('popstate', onBack);

    const socket = io({ transports: ['websocket', 'polling'] });
    socketRef.current = socket;
    socket.on('connect', () => {
      setConnected(true);
      const cur = loadSaved();
      if (cur.code && cur.name) {
        socket.emit('join', { code: cur.code, name: cur.name, playerId: cur.playerId, photo: cur.photo ?? '' }, (ack: Ack) => {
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
    socket.on('state', (st: RoomState) => {
      const prev = latest.current;
      latest.current = st;
      const end = st.timeLeft != null ? Date.now() + st.timeLeft : null;
      const newPage = prev?.code === st.code && (prev.phase !== st.phase || prev.round !== st.round);
      if (!newPage || calm() || !document.startViewTransition) {
        setState(st);
        setDeadline(end);
        return;
      }
      // the old page slides out and the new one slides in (see ::view-transition in globals.css)
      const slide = document.startViewTransition(() =>
        flushSync(() => {
          // a newer state may have arrived, or the player left, while the browser got ready
          if (latest.current !== st) return;
          setState(st);
          setDeadline(end);
        }),
      );
      for (const p of [slide.ready, slide.finished]) p.catch(() => {});
    });
    return () => {
      window.removeEventListener('popstate', onBack);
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
    const game = page === 'pick' || page === 'join' ? undefined : page;
    const ack = await send(kind, { name, code, game, playerId: saved.playerId, photo: saved.photo ?? '' });
    if (ack.ok && ack.code) {
      const next = { ...saved, name, code: ack.code };
      save(next);
      setSaved(next);
      history.replaceState(null, '', `?room=${ack.code}`);
    }
  };

  const changePhoto = async (photo?: string) => {
    if (!saved) return;
    if (state && saved.code === state.code) {
      const ack = await send('photo', { photo: photo ?? '' });
      if (!ack.ok) return;
    }
    const next = { ...saved, photo };
    save(next);
    setSaved(next);
  };

  const open = (next: Page) => {
    history.pushState(null, '', PAGE_URL[next]);
    setError('');
    setPage(next);
    window.scrollTo({ top: 0 });
  };

  const leave = async () => {
    await send('leave');
    if (saved) {
      const next = { ...saved, code: undefined };
      save(next);
      setSaved(next);
    }
    latest.current = null;
    setState(null);
    setPage('pick');
    history.replaceState(null, '', '/');
  };

  if (!saved) return <div className="shell" />;

  const inRoom = state && saved.code === state.code;

  return (
    <main className="shell">
      {inRoom ? (
        <RoomFrame state={state} error={error} onLeave={leave} connected={connected} photo={saved.photo} onPhoto={changePhoto}>
          {state.game === 'jurgun' && <JurgunRoom state={state} send={send} deadline={deadline} />}
          {state.game === 'spy' && <SpyRoomView state={state} send={send} deadline={deadline} />}
          {state.game === 'dream' && <DreamRoomView state={state} send={send} deadline={deadline} />}
          {state.game === 'tea' && <TeaRoomView state={state} send={send} deadline={deadline} />}
          {state.game === 'word' && <WordRoomView state={state} send={send} deadline={deadline} />}
        </RoomFrame>
      ) : page === 'pick' ? (
        <Picker onOpen={open} />
      ) : (
        <Home key={page} page={page} saved={saved} connected={connected} error={error} onEnter={enterRoom} onPhoto={changePhoto} onBack={() => open('pick')} />
      )}
    </main>
  );
}

// ---------------- First page: pick a game ----------------

function Picker({ onOpen }: { onOpen: (page: Page) => void }) {
  return (
    <>
      <h1 className="logo-big"><img src="/logo-white.png" alt="Jurgun" /></h1>
      <p className="tagline">วันนี้เล่นเกมไหนดี</p>
      {(Object.keys(GAMES) as GameId[]).map((id) => (
        <button key={id} className={`game-card ${id}`} onClick={() => onOpen(id)}>
          <span className="game-emoji">{GAMES[id].emoji}</span>
          <span className="grow">
            <span className="game-name">{GAMES[id].name}</span>
            <span className="game-about">{GAMES[id].about}</span>
            <span className="game-players">👥 {GAMES[id].players}</span>
          </span>
          <span className="game-go" aria-hidden="true">›</span>
        </button>
      ))}
      <button className="secondary block" onClick={() => onOpen('join')}>มีรหัสห้องแล้ว เข้าห้องเพื่อน</button>
    </>
  );
}

// ---------------- Name, picture, and joining or creating a room ----------------

function Home({ page, saved, connected, error, onEnter, onPhoto, onBack }: {
  page: Exclude<Page, 'pick'>;
  saved: Saved;
  connected: boolean;
  error: string;
  onEnter: (kind: 'create' | 'join', name: string, code?: string) => void;
  onPhoto: ChangePhoto;
  onBack: () => void;
}) {
  const game = page === 'join' ? undefined : GAMES[page];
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
      <div className="topbar">
        <button className="ghost back" onClick={onBack}>‹ เลือกเกม</button>
        <div className="logo"><img src="/logo-white.png" alt="Jurgun" /></div>
      </div>
      <h1 className="home-title">{game ? <><span>{game.emoji}</span> {game.name}</> : 'เข้าห้องเพื่อน'}</h1>
      {game && <p className="tagline">{game.tagline}</p>}
      <div className="card stack">
        <label className="small muted" htmlFor="name">ชื่อของคุณ</label>
        <input id="name" type="text" maxLength={16} value={name} placeholder="เช่น ทน" onChange={(e) => setName(e.target.value)} autoComplete="off" />
        <PhotoPicker photo={saved.photo} onPhoto={onPhoto} />
      </div>
      <div className="card stack">
        <h2>เข้าร่วมเกม</h2>
        <input type="text" inputMode="numeric" pattern="[0-9]*" className="code" maxLength={4} value={code} placeholder="รหัส เลข 4 หลัก" onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, ''))} autoComplete="off" />
        <button className="block" disabled={!connected || busy || !name.trim() || code.length !== 4} onClick={() => go('join')}>เข้าห้อง</button>
      </div>
      {game && (
        <div className="card stack">
          <h2>สร้างห้องเกม</h2>
          <p className="muted small" style={{ margin: 0 }}>สร้างห้องแล้วส่งรหัสให้เพื่อน คุณก็เล่นด้วยได้</p>
          <button className="pink block" disabled={!connected || busy || !name.trim()} onClick={() => go('create')}>สร้างห้อง</button>
        </div>
      )}
      {error && <div className="error">{error}</div>}
      {!connected && <p className="center muted small">กำลังเชื่อมต่อเซิร์ฟเวอร์…</p>}
      {page === 'jurgun' && <HowToPlay />}
      {page === 'spy' && <SpyHowToPlay />}
      {page === 'dream' && <DreamHowToPlay />}
      {page === 'tea' && <TeaHowToPlay />}
      {page === 'word' && <WordHowToPlay />}
    </>
  );
}
