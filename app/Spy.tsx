'use client';

import { useEffect, useRef, useState } from 'react';
import type { PublicPlayer, SpyResult, SpyState } from '@/lib/types';
import { AnimatedScores, Avatar, LobbyTop, Podium, ScoreList, Stepper, Timer, Waiting, type Send } from './shared';
import { sfx } from './sound';

interface PageProps {
  state: SpyState;
  send: Send;
  isHost: boolean;
}

export function SpyHowToPlay() {
  return (
    <details className="card small">
      <summary style={{ fontWeight: 800, cursor: 'pointer' }}>วิธีเล่น</summary>
      <ol className="muted" style={{ paddingLeft: 20, lineHeight: 1.6 }}>
        <li>ทุกคนได้การ์ดลับบอกสถานที่เดียวกัน พร้อมบทบาทของตัวเอง ยกเว้น <b>สายลับ</b> หนึ่งคนที่ไม่รู้ว่าอยู่ที่ไหน</li>
        <li>ผลัดกันถามออกเสียงตามวงกลม ถึงตาใคร คนนั้นเลือกถามใครก็ได้หนึ่งคำถาม เช่น “ปกติมาที่นี่กับใคร” ได้คำตอบแล้วกดส่งต่อให้คนถัดไป วนไปจนหมดเวลา</li>
        <li>อย่าตอบชัดเกินไป เพราะสายลับกำลังฟังอยู่ แต่ถ้าตอบกำกวมไป เพื่อนจะสงสัยคุณแทน</li>
        <li>หมดเวลา หรือเกินครึ่งห้องกดพร้อมโหวต ก็โหวตกันว่าใครคือสายลับ</li>
        <li>จับสายลับได้: ทุกคนที่เหลือได้ <b>+500</b> และคนที่โหวตถูกตัวได้เพิ่มอีก <b>+500</b></li>
        <li>จับผิดคน หรือคะแนนโหวตเสมอกัน: สายลับได้ <b>+1000</b></li>
        <li>ก่อนเริ่มโหวต สายลับหยุดเกมเพื่อทายสถานที่ได้หนึ่งครั้ง ทายถูกได้ <b>+1500</b> ทายผิดคนอื่นได้คนละ <b>+500</b></li>
      </ol>
    </details>
  );
}

export function SpyRoomView({ state, send, deadline }: { state: SpyState; send: Send; deadline: number | null }) {
  const isHost = state.hostId === state.you;
  const page = { state, send, isHost };
  return (
    <div className="page" key={`${state.phase}-${state.round}`}>
      {state.phase === 'lobby' && <SpyLobby {...page} />}
      {state.phase === 'talk' && <Talk {...page} deadline={deadline} />}
      {state.phase === 'vote' && <Accuse {...page} deadline={deadline} />}
      {state.phase === 'result' && state.result && <Result {...page} result={state.result} />}
      {state.phase === 'final' && <SpyFinal {...page} />}
    </div>
  );
}

// ---------------- Lobby ----------------

function SpyLobby({ state, send, isHost }: PageProps) {
  const active = state.players.filter((p) => p.connected).length;
  return (
    <>
      <LobbyTop state={state} send={send} isHost={isHost} />
      <div className="card stack">
        <Stepper label="จำนวนรอบ" value={state.settings.rounds} min={1} max={15} disabled={!isHost} onChange={(rounds) => send('settings', { rounds })} />
        <Stepper label="เวลาถามตอบ (นาที)" value={state.settings.minutes} min={2} max={12} disabled={!isHost} onChange={(minutes) => send('settings', { minutes })} />
      </div>
      {isHost ? (
        <button className="pink block" disabled={active < 3} onClick={() => send('start')}>
          {active < 3 ? 'รอผู้เล่นอย่างน้อย 3 คน…' : `เริ่มเกม (${active} คน)`}
        </button>
      ) : (
        <p className="center muted">รอหัวห้องเริ่มเกม…</p>
      )}
      <SpyHowToPlay />
    </>
  );
}

// ---------------- Secret card ----------------

/** Face down until tapped. Both kinds look alike from across the table: same colours, same size. */
function SecretCard({ state, onGuess }: { state: SpyState; onGuess?: () => void }) {
  const [open, setOpen] = useState(false);
  const { secret } = state;
  if (!secret) {
    return (
      <div className="card center">
        <div className="big-emoji">⏳</div>
        <div>รอบนี้เริ่มไปแล้ว รอเล่นรอบหน้านะ</div>
      </div>
    );
  }
  const place = !secret.spy ? state.places.find((p) => p.name === secret.place) : undefined;
  return (
    <div className="stack">
      <button className={`secret ${open ? 'open' : ''}`} aria-expanded={open} onClick={() => setOpen(!open)}>
        {!open ? (
          <>
            <span className="secret-emoji">🤫</span>
            <span className="secret-main">การ์ดลับของคุณ</span>
            <span className="secret-sub">แตะเพื่อดู อย่าให้ใครเห็นนะ</span>
          </>
        ) : secret.spy ? (
          <>
            <span className="secret-emoji">🕵️</span>
            <span className="secret-main">คุณคือสายลับ!</span>
            <span className="secret-sub">ทำตัวเนียน ๆ แล้วเดาว่าที่นี่คือที่ไหน</span>
          </>
        ) : (
          <>
            <span className="secret-emoji">{place?.emoji}</span>
            <span className="secret-main">{secret.place}</span>
            <span className="secret-sub">บทบาทของคุณ: <b>{secret.job}</b></span>
          </>
        )}
      </button>
      {open && <div className="center muted small">แตะการ์ดอีกครั้งเพื่อปิด</div>}
      {open && secret.spy && onGuess && <button className="secondary" onClick={onGuess}>ฉันรู้แล้วว่าที่ไหน</button>}
    </div>
  );
}

// ---------------- Questions ----------------

/** A point on the circle, in percent of its box. Turn 0 is at the top, going clockwise. */
const onCircle = (turn: number, r: number) => {
  const a = (turn - 0.25) * 2 * Math.PI;
  return { x: 50 + r * Math.cos(a), y: 50 + r * Math.sin(a) };
};

/** Whose turn it is to ask, and who comes after them. The same on every phone. */
function Circle({ state, send, isHost }: PageProps) {
  const ring = state.order.map((id) => state.players.find((p) => p.id === id)).filter((p): p is PublicPlayer => !!p);
  const n = ring.length;
  const at = ring.findIndex((p) => p.id === state.askerId);
  const asker = ring[at];
  const upNext = ring[(at + 1) % n];
  const myTurn = asker?.id === state.you;
  const amNext = upNext?.id === state.you;

  // a sound when it becomes your turn to ask, but not after a reload of the page
  const last = useRef(state.turn);
  useEffect(() => {
    if (state.turn !== last.current && myTurn) sfx.pop();
    last.current = state.turn;
  }, [state.turn, myTurn]);

  if (!asker || !upNext) return null;
  const nameOf = (p: PublicPlayer) => (p.id === state.you ? 'คุณ' : p.name);
  return (
    <div className="card stack">
      <div className={`ask-ring ${n > 9 ? 'many' : ''}`} role="img" aria-label={`ลำดับการถาม: ${[...ring, ring[0]].map((p) => p.name).join(' ต่อด้วย ')}`}>
        <svg viewBox="0 0 100 100" aria-hidden="true">
          {ring.map((p, i) => {
            const on = i === at;
            const pad = Math.min(0.03, 0.2 / n);
            const from = onCircle(i / n + pad, 26);
            const to = onCircle((i + 1) / n - pad, 26);
            const angle = ((i + 1) / n - pad) * 360;
            return (
              <g key={p.id} className={on ? 'on' : ''}>
                <path d={`M${from.x} ${from.y}A26 26 0 0 1 ${to.x} ${to.y}`} />
                <polygon points="0,-2.4 3.6,0 0,2.4" transform={`translate(${to.x} ${to.y}) rotate(${angle})`} />
              </g>
            );
          })}
        </svg>
        {ring.map((p, i) => {
          const { x, y } = onCircle(i / n, 40);
          return (
            <div key={p.id} className={`ask-seat ${p === asker ? 'asking' : p === upNext ? 'next' : ''}`} style={{ left: `${x}%`, top: `${y}%` }}>
              <Avatar p={p} />
              <span className="ask-name">{nameOf(p)}</span>
              {p.id === state.starterId && <span className="ask-first">เริ่ม</span>}
            </div>
          );
        })}
        <div className="ask-now" aria-hidden="true">
          <span className="small">คนถามตอนนี้</span>
          <b className="ask-who">{nameOf(asker)}</b>
          <span className="small ask-after">ต่อไป {nameOf(upNext)}</span>
        </div>
      </div>
      <div className="center small" aria-live="polite">
        {myTurn ? <><b>ตาคุณถาม</b> เลือกถามใครก็ได้หนึ่งคำถาม</> : <><b>{asker.name}</b> เลือกถามใครก็ได้{amNext && ' ต่อไปเป็นตาคุณ'}</>}
      </div>
      {(myTurn || amNext || isHost) && (
        <button className={`block ${myTurn ? '' : 'secondary'}`} onClick={() => send('next', { turn: state.turn })}>
          {myTurn ? `ถามเสร็จแล้ว ต่อไป ${upNext.name}` : amNext ? 'ถึงตาฉันถามแล้ว' : `ไปต่อที่ ${upNext.name}`}
        </button>
      )}
    </div>
  );
}

function Talk({ state, send, isHost, deadline }: PageProps & { deadline: number | null }) {
  const [guessing, setGuessing] = useState(false);
  const [crossed, setCrossed] = useState<Set<string>>(new Set());
  const playing = !!state.secret;
  const ready = state.ready.includes(state.you);

  const cross = (name: string) =>
    setCrossed((old) => {
      const next = new Set(old);
      if (!next.delete(name)) next.add(name);
      return next;
    });

  return (
    <>
      <Timer deadline={deadline} total={state.settings.minutes * 60_000} />
      <SecretCard state={state} onGuess={() => setGuessing(true)} />
      <Circle state={state} send={send} isHost={isHost} />
      {playing && (
        <button className={`block ${ready ? 'secondary' : ''}`} aria-pressed={ready} onClick={() => send('ready')}>
          {ready ? '✓ พร้อมโหวตแล้ว' : 'พร้อมโหวต'} ({state.ready.length}/{state.readyNeeded})
        </button>
      )}
      <div className="card">
        <h2>สถานที่ที่เป็นไปได้</h2>
        <p className="muted small" style={{ marginTop: 0 }}>แตะเพื่อขีดฆ่าที่ที่ไม่น่าใช่ เห็นเฉพาะคุณ</p>
        <div className="places">
          {state.places.map((p) => (
            <button key={p.name} className={`place ${crossed.has(p.name) ? 'crossed' : ''}`} aria-pressed={crossed.has(p.name)} onClick={() => cross(p.name)}>
              <span>{p.emoji}</span>{p.name}
            </button>
          ))}
        </div>
      </div>
      {isHost && <button className="secondary" onClick={() => send('advance')}>เริ่มโหวตเลย</button>}
      {guessing && <Guess state={state} send={send} crossed={crossed} onClose={() => setGuessing(false)} />}
    </>
  );
}

function Guess({ state, send, crossed, onClose }: { state: SpyState; send: Send; crossed: Set<string>; onClose: () => void }) {
  const [pick, setPick] = useState('');
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="sheet-back" onClick={onClose}>
      <div className="sheet stack" role="dialog" aria-modal="true" aria-label="ทายสถานที่" onClick={(e) => e.stopPropagation()}>
        <h2 style={{ margin: 0 }}>ที่นี่คือที่ไหน</h2>
        <div className="small">ทายได้ครั้งเดียวและจบรอบทันที ถูกได้ +1500 ผิดคนอื่นได้คนละ +500</div>
        <div className="places scroll">
          {state.places.map((p) => (
            <button key={p.name} className={`place ${pick === p.name ? 'on' : crossed.has(p.name) ? 'crossed' : ''}`} aria-pressed={pick === p.name} onClick={() => setPick(p.name)}>
              <span>{p.emoji}</span>{p.name}
            </button>
          ))}
        </div>
        <button className="block" disabled={!pick} onClick={() => send('guess', { place: pick })}>{pick ? `ทายว่า ${pick}` : 'เลือกสถานที่ก่อน'}</button>
        <button className="ghost" onClick={onClose}>ยังไม่ทาย</button>
      </div>
    </div>
  );
}

// ---------------- Vote ----------------

function Accuse({ state, send, isHost, deadline }: PageProps & { deadline: number | null }) {
  const suspects = state.players.filter((p) => p.id !== state.you && state.playing.includes(p.id));
  return (
    <>
      <Timer deadline={deadline} total={60_000} />
      <div className="card center">
        <div className="big-emoji">🗳️</div>
        <h2 style={{ margin: 0 }}>ใครคือสายลับ?</h2>
        <div className="muted small">{!state.secret ? 'รอบนี้คุณไม่ได้เล่น รอดูผลนะ' : state.myVote ? 'โหวตแล้ว ยังเปลี่ยนใจได้นะ' : 'คุยกันได้ แล้วเลือกคนที่น่าสงสัยที่สุด'}</div>
      </div>
      {state.secret && (
        <div className="stack">
          {suspects.map((p) => (
            <button key={p.id} className={`option suspect ${state.myVote === p.id ? 'picked' : ''}`} aria-pressed={state.myVote === p.id} onClick={() => send('vote', { optionId: p.id })}>
              <Avatar p={p} /> <span>{p.name}</span>
            </button>
          ))}
        </div>
      )}
      <Waiting players={state.players} done={(p) => p.voted} label="คนโหวตแล้ว" only={state.playing} />
      {state.secret && <SecretCard state={state} />}
      {isHost && <button className="secondary" onClick={() => send('advance')}>ดูผลเลย</button>}
    </>
  );
}

// ---------------- Result ----------------

const HEADLINES: Record<SpyResult['end'], [emoji: string, title: string]> = {
  caught: ['🚨', 'จับสายลับได้แล้ว!'],
  escaped: ['💨', 'สายลับหนีรอด!'],
  guessed: ['🎯', 'สายลับทายสถานที่ถูก!'],
  missed: ['🙈', 'สายลับทายผิด!'],
  gone: ['🚪', 'รอบนี้เล่นต่อไม่ได้'],
};

function Result({ state, send, isHost, result }: PageProps & { result: SpyResult }) {
  const player = (id?: string) => state.players.find((p) => p.id === id);
  const spy = player(result.spyId);
  const accused = player(result.accused);
  const [emoji, title] = HEADLINES[result.end];
  const emojiOf = (name: string) => state.places.find((p) => p.name === name)?.emoji;
  const enough = state.players.filter((p) => p.connected).length >= 3;
  const last = state.round >= state.totalRounds || !enough;

  useEffect(() => {
    const won = (state.gained?.[state.you] ?? 0) > 0;
    const t = setTimeout(() => (won ? sfx.win() : sfx.lose()), 300);
    return () => clearTimeout(t);
    // once per round: the page is remounted for every result
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const votes = state.players
    .filter((p) => Object.values(result.votes).includes(p.id))
    .map((p) => ({ p, by: Object.entries(result.votes).filter(([, t]) => t === p.id).map(([v]) => player(v)).filter((v): v is PublicPlayer => !!v) }))
    .sort((a, b) => b.by.length - a.by.length);

  return (
    <>
      <div className="card center">
        <div className="big-emoji trophy">{emoji}</div>
        <h2 className="winner" style={{ fontSize: 28 }}>{title}</h2>
        {result.end === 'escaped' && (
          <div className="muted">{accused ? `ทุกคนไปโหวต ${accused.name} แทน` : Object.keys(result.votes).length ? 'คะแนนโหวตเสมอกัน' : 'ไม่มีใครโหวตเลย'}</div>
        )}
        {result.end === 'missed' && <div className="muted">ทายว่า {emojiOf(result.guess!)} {result.guess}</div>}
        {result.end === 'gone' && <div className="muted">{spy ? 'เหลือผู้เล่นไม่พอ รอบนี้ไม่มีใครได้คะแนน' : 'สายลับออกจากเกมไปแล้ว รอบนี้ไม่มีใครได้คะแนน'}</div>}
        <div className="answers">
          <div className="answer-box">
            <span className="muted small">สายลับคือ</span>
            {spy ? <Avatar p={spy} /> : <span className="answer-emoji">🕵️</span>}
            <b>{result.spyName}</b>
          </div>
          <div className="answer-box">
            <span className="muted small">สถานที่คือ</span>
            <span className="answer-emoji">{emojiOf(result.place)}</span>
            <b>{result.place}</b>
          </div>
        </div>
      </div>
      {votes.length > 0 && (
        <div className="card stack">
          <h2 style={{ margin: 0 }}>ใครโหวตใคร</h2>
          {votes.map(({ p, by }) => (
            <div key={p.id} className="vote-row">
              <Avatar p={p} />
              <span className="grow"><b>{p.name}</b>{p.id === result.spyId && ' 🕵️'}<br /><span className="muted small">{by.length} โหวต: {by.map((v) => v.name).join(', ')}</span></span>
            </div>
          ))}
        </div>
      )}
      <div className="card">
        <h2>ตารางคะแนน</h2>
        <AnimatedScores state={state} />
      </div>
      {isHost ? (
        <button className="pink block" onClick={() => send('advance')}>{last ? 'ดูผลสุดท้าย' : 'รอบถัดไป'}</button>
      ) : (
        <p className="center muted small">รอหัวห้องไปต่อ…</p>
      )}
    </>
  );
}

function SpyFinal({ state, send, isHost }: PageProps) {
  return (
    <Podium players={state.players}>
      <div className="card"><ScoreList state={state} /></div>
      {isHost ? (
        <button className="pink block" onClick={() => send('advance')}>เล่นอีกรอบ</button>
      ) : (
        <p className="center muted small">รอหัวห้องเริ่มเกมใหม่…</p>
      )}
    </Podium>
  );
}
