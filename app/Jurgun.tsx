'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import QRCode from 'qrcode';
import type { Ack, ClientState, PublicPlayer } from '@/lib/types';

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
      if (!socket?.connected) return resolve({ ok: false, error: 'Not connected. Reconnecting…' });
      socket.timeout(8000).emit(event, payload ?? {}, (err: Error | null, ack: Ack) => {
        const result = err ? { ok: false, error: 'The server did not answer. Try again.' } : ack;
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
      <h1 className="logo logo-big">Jur<span>gun</span></h1>
      <p className="tagline">Make up fake answers. Fool your friends. Find the truth.</p>
      <div className="card stack">
        <label className="small muted" htmlFor="name">Your name</label>
        <input id="name" type="text" maxLength={16} value={name} placeholder="e.g. Captain Bluff" onChange={(e) => setName(e.target.value)} autoComplete="off" />
      </div>
      <div className="card stack">
        <h2>Join a game</h2>
        <input type="text" className="code" maxLength={4} value={code} placeholder="CODE" onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))} autoComplete="off" />
        <button className="block" disabled={!connected || busy || !name.trim() || code.length !== 4} onClick={() => go('join')}>Join</button>
      </div>
      <div className="card stack">
        <h2>Host a game</h2>
        <p className="muted small" style={{ margin: 0 }}>Start a room and get a code for your friends. You play too.</p>
        <button className="pink block" disabled={!connected || busy || !name.trim()} onClick={() => go('create')}>Create room</button>
      </div>
      {error && <div className="error">{error}</div>}
      {!connected && <p className="center muted small">Connecting to the server…</p>}
      <HowToPlay />
    </>
  );
}

function HowToPlay() {
  return (
    <details className="card small">
      <summary style={{ fontWeight: 800, cursor: 'pointer' }}>How to play</summary>
      <ol className="muted" style={{ paddingLeft: 20, lineHeight: 1.6 }}>
        <li>Everyone sees the same weird question with a blank.</li>
        <li>Secretly write a fake answer that sounds real.</li>
        <li>All the fakes are mixed with the real answer. Vote for the one you think is true.</li>
        <li>Find the truth: <b>+1000</b>. Each friend who falls for your fake: <b>+500</b>.</li>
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

  return (
    <>
      <div className="topbar">
        <h1 className="logo">Jur<span>gun</span></h1>
        <div className="row">
          {state.phase !== 'lobby' && <span className="pill">Round {state.round}/{state.totalRounds}</span>}
          <span className="pill">{state.code}</span>
        </div>
      </div>
      {!connected && <div className="error">Connection lost. Reconnecting…</div>}

      {state.phase === 'lobby' && <Lobby state={state} send={send} isHost={isHost} />}
      {state.phase === 'answer' && <AnswerPhase state={state} send={send} deadline={deadline} isHost={isHost} />}
      {state.phase === 'vote' && <VotePhase state={state} send={send} deadline={deadline} isHost={isHost} />}
      {state.phase === 'reveal' && <Reveal state={state} byId={byId} send={send} isHost={isHost} />}
      {state.phase === 'scores' && <Scores state={state} send={send} isHost={isHost} />}
      {state.phase === 'final' && <Final state={state} send={send} isHost={isHost} />}

      {error && <div className="error">{error}</div>}
      <div className="footer-actions">
        <div className="center muted small">
          You are <b style={{ color: me?.color }}>{me?.name}</b>{isHost && ' (host)'} · {me?.score ?? 0} pts
        </div>
        <button className="ghost" onClick={() => confirmLeave(onLeave)}>Leave game</button>
      </div>
    </>
  );
}

function confirmLeave(onLeave: () => void) {
  if (window.confirm('Leave this game? Your score will be lost.')) onLeave();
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
  if (!deadline) return null;
  return (
    <div className="row">
      <div className="timer grow"><div style={{ width: `${(left / total) * 100}%` }} /></div>
      <span className="small muted" style={{ width: 34, textAlign: 'right' }}>{Math.ceil(left / 1000)}s</span>
    </div>
  );
}

function Prompt({ state }: { state: ClientState }) {
  const parts = (state.prompt ?? '').split('___');
  return (
    <div>
      {state.deckName && <div className="deck-label">{state.deckName}</div>}
      <p className="prompt">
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

function Waiting({ players, done, label }: { players: PublicPlayer[]; done: (p: PublicPlayer) => boolean; label: string }) {
  const active = players.filter((p) => p.connected);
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
    const url = `${location.origin}/?room=${state.code}`;
    setJoinUrl(url);
    QRCode.toDataURL(url, { margin: 1, width: 296 }).then(setQr).catch(() => {});
  }, [state.code]);

  const toggleDeck = (id: string) => {
    const on = state.settings.decks.includes(id);
    const decks = on ? state.settings.decks.filter((d) => d !== id) : [...state.settings.decks, id];
    send('settings', { decks });
  };

  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: 'Join my Jurgun game', url: joinUrl });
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
        <div className="small muted">Room code</div>
        <div className="room-code">{state.code}</div>
        <div className="small muted">Friends go to <b>{joinUrl.replace(/\/\?room=.*/, '')}</b> and enter the code, or scan:</div>
        {qr && <img className="qr" src={qr} alt="QR code to join" />}
        <button className="secondary" style={{ marginTop: 12, fontSize: 15 }} onClick={share}>{copied ? 'Link copied!' : 'Share invite link'}</button>
      </div>

      <div className="card">
        <h2>Players ({state.players.length})</h2>
        <div className="players">
          {state.players.map((p) => (
            <span key={p.id} className={`player-chip ${p.connected ? '' : 'offline'}`}>
              <Avatar p={p} /> {p.name}
              {p.id === state.hostId && ' 👑'}
              {isHost && p.id !== state.you && (
                <button className="x" title="Remove player" onClick={() => send('kick', { playerId: p.id })}>×</button>
              )}
            </span>
          ))}
        </div>
      </div>

      <div className="card">
        <h2>Decks</h2>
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
          <b>Rounds</b>
          <div className="stepper">
            <button className="secondary" disabled={!isHost || state.settings.rounds <= 1} onClick={() => send('settings', { rounds: state.settings.rounds - 1 })}>−</button>
            <b>{state.settings.rounds}</b>
            <button className="secondary" disabled={!isHost || state.settings.rounds >= 20} onClick={() => send('settings', { rounds: state.settings.rounds + 1 })}>+</button>
          </div>
        </div>
      </div>

      {isHost ? (
        <button className="pink block" disabled={active < 2} onClick={() => send('start')}>
          {active < 2 ? 'Waiting for players…' : `Start game with ${active} players`}
        </button>
      ) : (
        <p className="center muted">Waiting for the host to start…</p>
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
      <div className="card"><Prompt state={state} /></div>
      {submitted ? (
        <div className="card center stack">
          <div className="big-emoji">🤫</div>
          <div>Your fake: <b>“{state.myAnswer}”</b></div>
          <button className="ghost" onClick={() => { setText(state.myAnswer ?? ''); setEditing(true); }}>Change it</button>
        </div>
      ) : (
        <form className="card stack" onSubmit={submit}>
          <label className="small muted" htmlFor="fake">Write a fake answer that sounds real</label>
          <input id="fake" type="text" maxLength={60} value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" autoFocus />
          <button className="block" disabled={busy || !text.trim()}>Lock it in</button>
        </form>
      )}
      <Waiting players={state.players} done={(p) => p.submitted} label="answers in" />
      {isHost && <button className="secondary" onClick={() => send('advance')}>Skip to voting</button>}
    </>
  );
}

// ---------------- Vote ----------------

function VotePhase({ state, send, deadline, isHost }: { state: ClientState; send: Send; deadline: number | null; isHost: boolean }) {
  return (
    <>
      <Timer deadline={deadline} total={45_000} />
      <div className="card"><Prompt state={state} /></div>
      <div className="small muted center">{state.myVote ? 'Vote locked. You can still switch.' : 'Which one is the real answer?'}</div>
      <div className="stack">
        {state.options?.map((o) => (
          <button
            key={o.id}
            className={`option ${o.mine ? 'mine' : ''} ${state.myVote === o.id ? 'picked' : ''}`}
            disabled={o.mine}
            onClick={() => send('vote', { optionId: o.id })}
          >
            {o.text} {o.mine && <span className="small">(yours)</span>}
          </button>
        ))}
      </div>
      <Waiting players={state.players} done={(p) => p.voted} label="votes in" />
      {isHost && <button className="secondary" onClick={() => send('advance')}>Reveal now</button>}
    </>
  );
}

// ---------------- Reveal ----------------

function Reveal({ state, byId, send, isHost }: { state: ClientState; byId: Map<string, PublicPlayer>; send: Send; isHost: boolean }) {
  const names = (ids: string[]) => ids.map((id) => byId.get(id)?.name ?? 'someone').join(', ');
  const truth = state.reveal?.find((r) => r.isTruth);
  const gotIt = truth && state.myVote === truth.id;
  const fooledBy = state.reveal?.find((r) => r.id === state.myVote && !r.isTruth);
  const myGain = state.gained?.[state.you] ?? 0;
  const items = state.reveal ?? [];
  const stepDelay = 0.9;

  return (
    <>
      <div className="card"><Prompt state={state} /></div>
      <div className="stack">
        {items.map((r, i) => (
          <div key={r.id} className={`reveal-item ${r.isTruth ? 'truth' : ''}`} style={{ animationDelay: `${i * stepDelay}s` }}>
            <div className="answer">{r.text}</div>
            <div className="meta">
              {r.isTruth ? <span className="tag truth">THE TRUTH</span> : <span className="tag lie">FAKE by {names(r.authors) || '?'}</span>}
              {r.voters.length > 0 ? <span>picked by {names(r.voters)}</span> : <span>nobody picked this</span>}
            </div>
          </div>
        ))}
      </div>
      <div className="card center reveal-item" style={{ animationDelay: `${items.length * stepDelay}s` }}>
        <div className="big-emoji">{gotIt ? '🎯' : fooledBy ? '🙈' : '🤷'}</div>
        <div style={{ fontWeight: 800, fontSize: 20 }}>
          {gotIt ? 'You found the truth!' : fooledBy ? `${names(fooledBy.authors)} fooled you!` : 'You didn’t vote.'}
        </div>
        <div className="muted">+{myGain} points this round</div>
      </div>
      {isHost ? (
        <button className="block" onClick={() => send('advance')}>{state.round >= state.totalRounds ? 'Final results' : 'Show scores'}</button>
      ) : (
        <p className="center muted small">The host will continue…</p>
      )}
    </>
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
        <h2>Scoreboard</h2>
        <ScoreList state={state} />
      </div>
      {isHost ? (
        <button className="pink block" onClick={() => send('advance')}>Next question</button>
      ) : (
        <p className="center muted small">Next question coming up when the host is ready…</p>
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
        <h2 style={{ fontSize: 26 }}>{first?.name} wins!</h2>
        <div className="podium">
          {second && <div className="step p2"><div>{second.name}</div><div className="block">2</div></div>}
          {first && <div className="step p1"><div>{first.name}</div><div className="block">1</div></div>}
          {third && <div className="step p3"><div>{third.name}</div><div className="block">3</div></div>}
        </div>
      </div>
      <div className="card"><ScoreList state={{ ...state, gained: {} }} /></div>
      {isHost ? (
        <button className="pink block" onClick={() => send('advance')}>Play again</button>
      ) : (
        <p className="center muted small">Waiting for the host to start a new game…</p>
      )}
    </>
  );
}
