'use client';

import { useEffect, useRef, useState } from 'react';
import type { WordCatch, WordLevel, WordState } from '@/lib/types';
import { AnimatedScores, Avatar, LobbyTop, Podium, ScoreList, Stepper, Timer, type Send } from './shared';
import { sfx } from './sound';

interface PageProps {
  state: WordState;
  send: Send;
  isHost: boolean;
}

const LEVELS: [level: WordLevel, emoji: string, name: string, about: string][] = [
  ['easy', '😊', 'ง่าย', 'คำที่พูดกันทุกวัน เผลอหลุดปากได้ตลอด'],
  ['medium', '🤔', 'ปานกลาง', 'คำที่รู้จักกันดี แต่ต้องชวนคุยให้ถูกเรื่องถึงจะหลุด'],
  ['hard', '🔥', 'ยาก', 'คำที่นาน ๆ จะพูดที ต้องวางแผนหลอกล่อกันหน่อย'],
  ['store', '🛒', 'ของใน 7-11', 'ของกินของใช้ในร้านสะดวกซื้อ พร้อมหัวข้อชวนคุยที่เข้ากัน'],
  ['catchphrase', '💬', 'คำติดปาก', 'คำที่พูดโดยไม่รู้ตัว หลุดแทบทุกประโยค เล่นไวและฮา'],
  ['food', '🍲', 'อาหารไทย', 'ของคาวของหวาน คุยเรื่องกินทีไรมีหลุด'],
  ['travel', '✈️', 'ท่องเที่ยว', 'ที่เที่ยว การเดินทาง และของในกระเป๋า'],
];

export function WordHowToPlay() {
  return (
    <details className="card small">
      <summary style={{ fontWeight: 800, cursor: 'pointer' }}>วิธีเล่น</summary>
      <ol className="muted" style={{ paddingLeft: 20, lineHeight: 1.6 }}>
        <li>ทุกคนมี <b>คำต้องห้าม</b> ของตัวเอง เพื่อนเห็นคำของเรา แต่เราไม่เห็น</li>
        <li>คุยกันออกเสียงตามปกติ แล้วหลอกล่อให้เพื่อนพูดคำของตัวเองออกมา</li>
        <li>คิดไม่ออกว่าจะหลอกยังไง แตะ <b>💡 พูดยังไงดี</b> ใต้คำของเพื่อน เจ้าของคำไม่เห็นคำแนะนำนี้</li>
        <li>ได้ยินใครพูดคำต้องห้าม กด <b>จับ!</b> ทันที แล้วให้เพื่อนอีกคนกดยืนยัน</li>
        <li>จับได้: คนที่กดได้ <b>+500</b> คนที่โดนจับจะได้คำใหม่แล้วเล่นต่อ</li>
        <li>ใครไม่โดนจับเลยจนหมดเวลา ได้ <b>+1000</b></li>
        <li>ห้ามเงียบ และห้ามบอกใบ้ว่าคำของเพื่อนคืออะไร</li>
      </ol>
    </details>
  );
}

export function WordRoomView({ state, send, deadline }: { state: WordState; send: Send; deadline: number | null }) {
  const isHost = state.hostId === state.you;
  const page = { state, send, isHost };
  return (
    <div className="page" key={`${state.phase}-${state.round}`}>
      {state.phase === 'lobby' && <WordLobby {...page} />}
      {state.phase === 'talk' && <Talk {...page} deadline={deadline} />}
      {state.phase === 'result' && <Result {...page} />}
      {state.phase === 'final' && <WordFinal {...page} />}
    </div>
  );
}

function WordLobby({ state, send, isHost }: PageProps) {
  const active = state.players.filter((p) => p.connected).length;
  return (
    <>
      <LobbyTop state={state} send={send} isHost={isHost} />
      <div className="card">
        <h2>หมวดคำ</h2>
        <div className="mode-toggle">
          {LEVELS.map(([level, emoji, name]) => (
            <button key={level} className={state.settings.level === level ? 'on' : ''} aria-pressed={state.settings.level === level} disabled={!isHost} onClick={() => send('settings', { level })}><span>{emoji}</span>{name}</button>
          ))}
        </div>
        <p className="muted small" style={{ marginBottom: 0 }}>{LEVELS.find(([level]) => level === state.settings.level)?.[3]}</p>
      </div>
      <div className="card stack">
        <Stepper label="จำนวนรอบ" value={state.settings.rounds} min={1} max={10} disabled={!isHost} onChange={(rounds) => send('settings', { rounds })} />
        <Stepper label="เวลาคุย (นาที)" value={state.settings.minutes} min={2} max={15} disabled={!isHost} onChange={(minutes) => send('settings', { minutes })} />
      </div>
      {isHost ? (
        <button className="pink block" disabled={active < 3} onClick={() => send('start')}>
          {active < 3 ? 'รอผู้เล่นอย่างน้อย 3 คน…' : `เริ่มเกม (${active} คน)`}
        </button>
      ) : (
        <p className="center muted">รอหัวห้องเริ่มเกม…</p>
      )}
      <WordHowToPlay />
    </>
  );
}

// ---------------- Talking ----------------

function Talk({ state, send, isHost, deadline }: PageProps & { deadline: number | null }) {
  const player = (id: string) => state.players.find((p) => p.id === id);
  const playing = state.playing.includes(state.you);
  const others = state.playing.filter((id) => id !== state.you).map(player).filter((p) => !!p);
  const toJudge = playing ? state.claims.filter((c) => c.byId !== state.you) : [];
  const caughtTimes = (id: string) => state.catches.filter((c) => c.targetId === id).length;

  // tell a player they were caught, but not again after a reload of the page
  const mine = state.catches.filter((c) => c.targetId === state.you);
  const seen = useRef(mine.length);
  const [caught, setCaught] = useState<WordCatch>();
  // the word whose hint is open: it closes by itself when that player gets a new word
  const [hinted, setHinted] = useState('');
  useEffect(() => {
    if (mine.length > seen.current) {
      setCaught(mine[mine.length - 1]);
      sfx.lose();
    }
    seen.current = mine.length;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mine.length]);

  return (
    <>
      <Timer deadline={deadline} total={state.settings.minutes * 60_000} />
      {toJudge.map((c) => (
        <div key={c.id} className="claim" role="alert">
          <div><b>{player(c.byId)?.name}</b> ได้ยิน <b>{player(c.targetId)?.name}</b> พูดว่า</div>
          <div className="claim-word">{state.words[c.targetId]}</div>
          <div className="claim-buttons">
            <button onClick={() => send('judge', { targetId: c.targetId, claimId: c.id, yes: true })}>พูดจริง</button>
            <button className="secondary" onClick={() => send('judge', { targetId: c.targetId, claimId: c.id, yes: false })}>ไม่ได้พูด</button>
          </div>
        </div>
      ))}
      {playing ? (
        <div className="card center my-word">
          <div className="small">คำต้องห้ามของคุณ · หมวด{LEVELS.find(([level]) => level === state.settings.level)?.[2]}</div>
          <div className="my-word-hidden">? ? ?</div>
          <div className="small">เพื่อนเห็นกันหมด ยกเว้นคุณ ระวังปากให้ดี{caughtTimes(state.you) > 0 && ` · โดนจับแล้ว ${caughtTimes(state.you)} ครั้ง`}</div>
        </div>
      ) : (
        <div className="card center muted">รอบนี้เริ่มไปแล้ว รอเล่นรอบหน้านะ</div>
      )}
      <div className="card topic">
        <span className="grow"><span className="muted small">ชวนคุยเรื่อง</span><br /><b>{state.topic}</b></span>
        {playing && <button className="secondary" onClick={() => send('topic')}>เปลี่ยน</button>}
      </div>
      <div className="card stack">
        <div>
          <h2 style={{ margin: 0 }}>หลอกให้เพื่อนพูด</h2>
          <div className="muted small">อย่าให้เจ้าตัวเห็นจอของคุณนะ</div>
        </div>
        {others.map((p) => {
          const claim = state.claims.find((c) => c.targetId === p.id);
          const byMe = claim?.byId === state.you;
          return (
            <div key={p.id}>
            <div className="word-row">
              <Avatar p={p} />
              <span className="grow">
                <span className="small muted">{p.name}{caughtTimes(p.id) > 0 && ` · โดนจับ ${caughtTimes(p.id)}`}{byMe && ' · รอเพื่อนยืนยัน…'}</span>
                <span className="friend-word">{state.words[p.id]}</span>
                {playing && <button className="hint-button" aria-expanded={hinted === state.words[p.id]} onClick={() => setHinted(hinted === state.words[p.id] ? '' : state.words[p.id])}>💡 {hinted === state.words[p.id] ? 'ปิด' : 'พูดยังไงดี'}</button>}
              </span>
              {playing && (claim ? (
                byMe ? (
                  <button className="secondary" onClick={() => send('judge', { targetId: p.id, claimId: claim.id, yes: false })}>ยกเลิก</button>
                ) : (
                  <span className="small muted">รอยืนยัน…</span>
                )
              ) : (
                <button onClick={() => { sfx.pop(); send('claim', { targetId: p.id }); }}>จับ!</button>
              ))}
            </div>
            {hinted === state.words[p.id] && state.hints?.[p.id] && <div className="hint"><span className="small">ลองแบบนี้</span><b>{state.hints[p.id]}</b></div>}
            </div>
          );
        })}
      </div>
      {isHost && <button className="secondary" onClick={() => send('advance')}>จบรอบเลย</button>}
      {caught && (
        <div className="sheet-back" onClick={() => setCaught(undefined)}>
          <div className="sheet stack center" role="dialog" aria-modal="true" aria-label="โดนจับแล้ว" onClick={(e) => e.stopPropagation()}>
            <div className="big-emoji">🙊</div>
            <h2 style={{ margin: 0 }}>โดนจับแล้ว!</h2>
            <div>{caught.byName} ได้ยินคุณพูดว่า</div>
            <div className="claim-word">{caught.word}</div>
            <div className="small">คุณได้คำใหม่แล้ว เล่นต่อได้เลย</div>
            <button className="block" onClick={() => setCaught(undefined)}>เล่นต่อ</button>
          </div>
        </div>
      )}
    </>
  );
}

// ---------------- Result ----------------

function Result({ state, send, isHost }: PageProps) {
  const safe = state.safe ?? [];
  const enough = state.players.filter((p) => p.connected).length >= 3;
  const last = state.round >= state.totalRounds || !enough;
  const safeNames = state.players.filter((p) => safe.includes(p.id)).map((p) => p.name);

  useEffect(() => {
    const won = (state.gained?.[state.you] ?? 0) > 0;
    const t = setTimeout(() => (won ? sfx.win() : sfx.lose()), 300);
    return () => clearTimeout(t);
    // once per round: the page is remounted for every result
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <div className="card center">
        <div className="big-emoji trophy">{safeNames.length ? '😇' : '🙊'}</div>
        <h2 className="winner" style={{ fontSize: 28 }}>{safeNames.length ? 'หมดเวลา!' : 'โดนจับกันหมด!'}</h2>
        <div className="muted">{safeNames.length ? `ไม่โดนจับเลย: ${safeNames.join(', ')}` : 'รอบนี้ไม่มีใครรอด'}</div>
      </div>
      <div className="card stack">
        <h2 style={{ margin: 0 }}>คำของแต่ละคน</h2>
        {state.players.filter((p) => state.playing.includes(p.id)).map((p) => (
          <div key={p.id} className="word-row">
            <Avatar p={p} />
            <span className="grow">
              <span className="small muted">{p.name}{safe.includes(p.id) && ' 😇 +1000'}</span>
              <span className="said">
                {state.catches.filter((c) => c.targetId === p.id).map((c) => <span key={c.id} className="said-word">🙊 {c.word}<small> จับโดย {c.byName}</small></span>)}
                <span className="kept-word">{state.words[p.id]}</span>
              </span>
            </span>
          </div>
        ))}
        <div className="muted small">🙊 คือคำที่หลุดปาก ส่วนอีกคำยังไม่ได้พูด</div>
      </div>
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

function WordFinal({ state, send, isHost }: PageProps) {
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
