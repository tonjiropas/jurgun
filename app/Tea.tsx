'use client';

import { useEffect, useRef, useState } from 'react';
import type { TeaLevel, TeaState } from '@/lib/types';
import { AnimatedScores, Avatar, LobbyTop, Podium, ScoreList, Stepper, Timer, TurnLoop, type Send } from './shared';
import { sfx } from './sound';

interface PageProps {
  state: TeaState;
  send: Send;
  isHost: boolean;
}

const LEVELS: [level: TeaLevel, emoji: string, name: string, about: string][] = [
  ['general', '😊', 'ทั่วไป', 'คำรอบตัวที่ทุกคนรู้จัก มีครบทุกเรื่อง'],
  ['store', '🛒', 'ของใน 7-11', 'ของกินของใช้ในร้านสะดวกซื้อ'],
  ['food', '🍲', 'อาหาร', 'อาหารไทย อาหารต่างชาติ ขนม และผลไม้'],
  ['animals', '🐘', 'สัตว์', 'ทำเสียงทำท่ากันให้เต็มที่'],
  ['jobs', '👩‍🚒', 'อาชีพ', 'คนนี้ทำงานอะไร ใบ้จากสิ่งที่เขาทำทุกวัน'],
  ['travel', '✈️', 'ท่องเที่ยว', 'ที่เที่ยว การเดินทาง และของในกระเป๋า'],
  ['hobbies', '⚽', 'กีฬาและงานอดิเรก', 'กีฬา ดนตรี และเรื่องที่ชอบทำยามว่าง'],
  ['kids', '👶', 'ลูก', 'เลี้ยงลูก ของเด็ก ของเล่น และวีรกรรมตัวแสบ'],
  ['home', '🏠', 'ของใช้ในบ้าน', 'ของในครัว ห้องนอน ห้องน้ำ และเครื่องมือช่าง'],
  ['actions', '🕺', 'ทำท่าใบ้', 'ลองใบ้ด้วยท่าทางอย่างเดียว ห้ามพูด ห้ามมีเสียง'],
  ['catchphrase', '💬', 'คำติดปาก', 'คำที่พูดโดยไม่รู้ตัว ต้องแกล้งให้หลุดออกมา'],
  ['hard', '🔥', 'คำยาก', 'คำที่นาน ๆ จะพูดที ต้องช่วยกันใบ้หลายคน'],
];

const SECONDS = [30, 45, 60, 90, 120, 180];

export function TeaHowToPlay() {
  return (
    <details className="card small">
      <summary style={{ fontWeight: 800, cursor: 'pointer' }}>วิธีเล่น</summary>
      <ol className="muted" style={{ paddingLeft: 20, lineHeight: 1.6 }}>
        <li>ผลัดกันเป็น <b>คนทาย</b> ทีละคน จอของคนทายจะไม่ขึ้นคำ ส่วนเพื่อนที่เหลือเห็นคำเดียวกันหมด</li>
        <li>เพื่อนช่วยกันใบ้ ทั้งพูด ทำท่า หรือถามล่อ ทำยังไงก็ได้ให้คนทาย <b>พูดคำนั้นออกมา</b></li>
        <li>ห้ามพูดคำนั้นเอง ห้ามสะกด และห้ามให้คนทายเห็นจอ</li>
        <li>คิดไม่ออก แตะ <b>💡 ใบ้ยังไงดี</b></li>
        <li>คนทายพูดถูก ใครก็ได้กด <b>ถูกแล้ว!</b> คำใหม่จะขึ้นทันที ถ้ายากไปกด <b>ข้าม</b></li>
        <li>คนทายได้ <b>+500</b> ต่อคำ พอหมดเวลา คนทายเลือกคนที่ใบ้เก่งที่สุด คนนั้นได้ <b>+500</b></li>
      </ol>
    </details>
  );
}

export function TeaRoomView({ state, send, deadline }: { state: TeaState; send: Send; deadline: number | null }) {
  const isHost = state.hostId === state.you;
  const page = { state, send, isHost };
  return (
    <>
    <TurnLoop state={state} nowId={state.guesserId} nowName={state.guesserName} over={state.phase === 'result'} label="คนทายตอนนี้" />
    <div className="page" key={`${state.phase}-${state.round}`}>
      {state.phase === 'lobby' && <TeaLobby {...page} />}
      {state.phase === 'ready' && <Ready {...page} />}
      {state.phase === 'guess' && <Guess {...page} deadline={deadline} />}
      {state.phase === 'pick' && <Pick {...page} deadline={deadline} />}
      {state.phase === 'result' && <Result {...page} />}
      {state.phase === 'final' && <TeaFinal {...page} />}
    </div>
    </>
  );
}

function TeaLobby({ state, send, isHost }: PageProps) {
  const active = state.players.filter((p) => p.connected).length;
  const { level, turns, seconds } = state.settings;
  return (
    <>
      <LobbyTop state={state} send={send} isHost={isHost} />
      <div className="card">
        <h2>หมวดคำ</h2>
        <div className="mode-toggle">
          {LEVELS.map(([id, emoji, name]) => (
            <button key={id} className={level === id ? 'on' : ''} aria-pressed={level === id} disabled={!isHost} onClick={() => send('settings', { level: id })}><span>{emoji}</span>{name}</button>
          ))}
        </div>
        <p className="muted small" style={{ marginBottom: 0 }}>{LEVELS.find(([id]) => id === level)?.[3]}</p>
      </div>
      <div className="card">
        <h2>เวลาต่อตา (วินาที)</h2>
        <div className="tea-seconds">
          {SECONDS.map((n) => (
            <button key={n} className={seconds === n ? 'on' : ''} aria-pressed={seconds === n} disabled={!isHost} onClick={() => send('settings', { seconds: n })}>{n}</button>
          ))}
        </div>
      </div>
      <div className="card stack">
        <Stepper label="เป็นคนทายคนละ (ตา)" value={turns} min={1} max={5} disabled={!isHost} onChange={(n) => send('settings', { turns: n })} />
      </div>
      {isHost ? (
        <button className="pink block" disabled={active < 2} onClick={() => send('start')}>
          {active < 2 ? 'รอผู้เล่นอย่างน้อย 2 คน…' : `เริ่มเกม (${active} คน)`}
        </button>
      ) : (
        <p className="center muted">รอหัวห้องเริ่มเกม…</p>
      )}
      <TeaHowToPlay />
    </>
  );
}

// ---------------- Who guesses ----------------

function Ready({ state, send, isHost }: PageProps) {
  const guesser = state.players.find((p) => p.id === state.guesserId);
  const mine = state.guesserId === state.you;
  useEffect(() => sfx.host(), []);
  return (
    <>
      <div className="card center tea-card">
        <div>ตานี้คนทายคือ</div>
        {guesser && <div className="tea-guesser"><Avatar p={guesser} /></div>}
        <div className="tea-name">{mine ? 'คุณ!' : state.guesserName}</div>
        <div className="small">{mine ? 'คุณจะไม่เห็นคำ ฟังเพื่อนใบ้แล้วพูดคำตอบออกมาดัง ๆ' : 'คุณจะเห็นคำ ช่วยกันใบ้โดยไม่พูดคำนั้นเอง'}</div>
      </div>
      {mine ? (
        <button className="pink block" onClick={() => send('go')}>พร้อมแล้ว เริ่มเลย</button>
      ) : (
        <p className="center">รอ <b>{state.guesserName}</b> กดเริ่ม แล้วระวังอย่าให้เห็นจอของคุณ</p>
      )}
      {isHost && !mine && <button className="secondary" onClick={() => send('advance')}>{state.guesserName} ไม่อยู่ ข้ามตานี้</button>}
    </>
  );
}

// ---------------- Guessing ----------------

function Guess({ state, send, isHost, deadline }: PageProps & { deadline: number | null }) {
  const mine = state.guesserId === state.you;
  // the number of the word whose hint is open: a new word closes it
  const [hinted, setHinted] = useState(0);
  const got = useRef(state.got);
  useEffect(() => {
    if (state.got > got.current) sfx.win();
    got.current = state.got;
  }, [state.got]);
  const solve = (yes: boolean) => send('solve', { wordNo: state.wordNo, got: yes });
  const open = hinted === state.wordNo;

  return (
    <>
      <Timer deadline={deadline} total={state.settings.seconds * 1000} />
      <div className="tea-count">
        <span>✅ ถูกแล้ว <b>{state.got}</b> คำ</span>
        {!!state.skipped && <span className="muted">ข้าม {state.skipped}</span>}
      </div>
      {mine ? (
        <>
          <div className="card center tea-card">
            <div>เพื่อนกำลังใบ้ให้คุณ</div>
            <div className="tea-word">?</div>
            <div className="small">พูดคำที่คิดออกมาดัง ๆ ได้เรื่อย ๆ ไม่มีหักคะแนน และห้ามแอบดูจอเพื่อน</div>
          </div>
          {state.lastGot && <div key={state.got} className="claim">ถูกต้อง! <b>{state.lastGot}</b></div>}
        </>
      ) : (
        <>
          <div className="card center tea-card">
            <div>ทำให้ <b>{state.guesserName}</b> พูดคำนี้</div>
            <div key={state.wordNo} className="tea-word">{state.word}</div>
            <div className="small">ห้ามพูดคำนี้เอง และห้ามให้ {state.guesserName} เห็นจอ</div>
          </div>
          <div className="tea-buttons">
            <button className="secondary" onClick={() => solve(false)}>ข้าม</button>
            <button className="tea-yes" onClick={() => solve(true)}>ถูกแล้ว!</button>
          </div>
          {state.hint && (
            <div>
              <button className="secondary block" aria-expanded={open} onClick={() => setHinted(open ? 0 : state.wordNo!)}>💡 {open ? 'ปิดคำแนะนำ' : 'ใบ้ยังไงดี'}</button>
              {open && <div className="hint"><span className="small">ลองแบบนี้</span><b>{state.hint}</b></div>}
            </div>
          )}
        </>
      )}
      {isHost && <button className="ghost" onClick={() => send('advance')}>จบตานี้เลย</button>}
    </>
  );
}

// ---------------- Best clues ----------------

function Pick({ state, send, isHost, deadline }: PageProps & { deadline: number | null }) {
  const mine = state.guesserId === state.you;
  return (
    <>
      <Timer deadline={deadline} total={30_000} />
      <div className="card center">
        <div className="big-emoji">👏</div>
        <h2 style={{ margin: 0 }}>{mine ? 'ใครใบ้เก่งที่สุด' : `${state.guesserName} กำลังเลือกคนที่ใบ้เก่งที่สุด`}</h2>
        <div className="muted small">คนที่ได้เลือกจะได้ +500</div>
      </div>
      {mine && state.players.filter((p) => p.id !== state.you).map((p) => (
        <button key={p.id} className="tea-pick" onClick={() => { sfx.pop(); send('vote', { optionId: p.id }); }}><Avatar p={p} /> <span className="grow">{p.name}</span></button>
      ))}
      <TeaWords state={state} />
      {isHost && <button className="secondary" onClick={() => send('advance')}>ข้าม</button>}
    </>
  );
}

function TeaWords({ state }: { state: TeaState }) {
  return (
    <div className="card">
      <h2>คำในตานี้</h2>
      <div className="said">
        {state.words.map((w, i) => <span key={i} className={w.got ? 'said-word' : 'kept-word'}>{w.got ? '✅ ' : ''}{w.word}</span>)}
      </div>
    </div>
  );
}

// ---------------- Result ----------------

function Result({ state, send, isHost }: PageProps) {
  const best = state.players.find((p) => p.id === state.bestId);
  const next = state.players.find((p) => p.id === state.nextId);
  useEffect(() => {
    const t = setTimeout(() => (state.got ? sfx.win() : sfx.lose()), 300);
    return () => clearTimeout(t);
    // once per turn: the page is remounted for every result
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <>
      <div className="card center">
        <div className="big-emoji trophy">{state.got ? '🎉' : '😅'}</div>
        <h2 className="winner" style={{ fontSize: 28 }}>{state.guesserName} ทายถูก {state.got} คำ</h2>
        {best && <div>👏 ใบ้เก่งที่สุด: <b>{best.name}</b></div>}
      </div>
      <TeaWords state={state} />
      <div className="card">
        <h2>ตารางคะแนน</h2>
        <AnimatedScores state={state} />
      </div>
      {next && <p className="center" style={{ margin: 0 }}>คนทายคนต่อไป: <b>{next.id === state.you ? 'คุณ' : next.name}</b></p>}
      {isHost ? (
        <button className="pink block" onClick={() => send('advance')}>{next ? 'ตาถัดไป' : 'ดูผลสุดท้าย'}</button>
      ) : (
        <p className="center muted small">รอหัวห้องไปต่อ…</p>
      )}
    </>
  );
}

function TeaFinal({ state, send, isHost }: PageProps) {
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
