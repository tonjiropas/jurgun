'use client';

import { useEffect, useState } from 'react';
import type { DreamState } from '@/lib/types';
import { AnimatedScores, Avatar, LobbyTop, Podium, ScoreList, Stepper, Timer, TurnLoop, Waiting, type Send } from './shared';
import { sfx } from './sound';

interface PageProps {
  state: DreamState;
  send: Send;
  isHost: boolean;
}

export function DreamHowToPlay() {
  return (
    <details className="card small">
      <summary style={{ fontWeight: 800, cursor: 'pointer' }}>วิธีเล่น</summary>
      <ol className="muted" style={{ paddingLeft: 20, lineHeight: 1.6 }}>
        <li>ทุกคนมีการ์ดภาพ 6 ใบในมือถือ ใช้ตาละ 1 ใบ แล้วจั่วใหม่ 1 ใบ และผลัดกันเป็น <b>คนใบ้</b></li>
        <li>คนใบ้เลือกหนึ่งภาพ แล้วพิมพ์คำใบ้เป็นคำหรือประโยคอะไรก็ได้</li>
        <li>คนอื่นเลือกภาพของตัวเองที่เข้ากับคำใบ้มาวางหลอก คนละ 1 ใบ</li>
        <li>ภาพทั้งหมดถูกสลับ แล้วทายกันว่าใบไหนเป็นของคนใบ้</li>
        <li>ทายถูก: ได้ <b>+1000</b></li>
        <li>มีคนทายถูกบ้างผิดบ้าง: คนใบ้ได้ <b>+1000</b> แต่ถ้าถูกหมดหรือผิดหมด คนใบ้ไม่ได้เลย จึงต้องใบ้ให้พอดี ๆ</li>
        <li>มีคนมาเลือกภาพหลอกของเรา: ได้ <b>+500</b> ต่อคน</li>
      </ol>
    </details>
  );
}

export function DreamRoomView({ state, send, deadline }: { state: DreamState; send: Send; deadline: number | null }) {
  const isHost = state.hostId === state.you;
  const page = { state, send, isHost };
  return (
    <>
    <TurnLoop state={state} nowId={state.tellerId} nowName={state.tellerName} over={state.phase === 'result'} label="คนใบ้ตอนนี้" />
    <div className="page" key={`${state.phase}-${state.round}`}>
      {state.phase === 'lobby' && <DreamLobby {...page} />}
      {state.phase === 'clue' && <Clue {...page} deadline={deadline} />}
      {state.phase === 'pick' && <Pick {...page} deadline={deadline} />}
      {state.phase === 'vote' && <Find {...page} deadline={deadline} />}
      {state.phase === 'result' && <Result {...page} />}
      {state.phase === 'final' && <DreamFinal {...page} />}
    </div>
    </>
  );
}

function DreamLobby({ state, send, isHost }: PageProps) {
  const active = state.players.filter((p) => p.connected).length;
  return (
    <>
      <LobbyTop state={state} send={send} isHost={isHost} />
      <div className="card stack">
        <Stepper label="เป็นคนใบ้คนละ (ครั้ง)" value={state.settings.turns} min={1} max={4} disabled={!isHost} onChange={(turns) => send('settings', { turns })} />
        <div className="muted small">ทั้งหมด {active * state.settings.turns} รอบ</div>
      </div>
      {isHost ? (
        <button className="pink block" disabled={active < 3} onClick={() => send('start')}>
          {active < 3 ? 'รอผู้เล่นอย่างน้อย 3 คน…' : `เริ่มเกม (${active} คน)`}
        </button>
      ) : (
        <p className="center muted">รอหัวห้องเริ่มเกม…</p>
      )}
      <DreamHowToPlay />
    </>
  );
}

// ---------------- Cards ----------------

const picture = (card: number) => `/cards/${card}.webp`;

/** A grid of cards. A tap opens the picture large, where it can be chosen. */
function CardGrid({ cards, chosen = [], blocked = [], fresh, action, onChoose, numbered }: {
  cards: number[];
  chosen?: number[];
  /** cards that can be looked at but not chosen: your own, on the table */
  blocked?: number[];
  /** the card you just drew */
  fresh?: number;
  /** text on the button under the large picture; without it the cards are only for looking */
  action?: string;
  onChoose?: (card: number) => void;
  numbered?: boolean;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const shown = open === null ? undefined : cards[open];

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(null);
      if (e.key === 'ArrowRight') setOpen((open + 1) % cards.length);
      if (e.key === 'ArrowLeft') setOpen((open + cards.length - 1) % cards.length);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, cards.length]);

  return (
    <>
      <div className="dream-grid">
        {cards.map((card, i) => (
          <button key={card} className={`dream-card ${chosen.includes(card) ? 'chosen' : ''}`} onClick={() => setOpen(i)}>
            <img src={picture(card)} alt={`ภาพที่ ${i + 1}`} />
            {card === fresh && <span className="dream-new">ใหม่</span>}
            {numbered && <span className="dream-no">{i + 1}</span>}
            {chosen.includes(card) && <span className="dream-tick">✓</span>}
            {blocked.includes(card) && <span className="dream-mine">ของคุณ</span>}
          </button>
        ))}
      </div>
      {open !== null && shown !== undefined && (
        <div className="sheet-back" onClick={() => setOpen(null)}>
          <div className="dream-view" role="dialog" aria-modal="true" aria-label={`ภาพที่ ${open + 1}`} onClick={(e) => e.stopPropagation()}>
            <img src={picture(shown)} alt={`ภาพที่ ${open + 1}`} />
            <div className="dream-nav">
              <button className="secondary" aria-label="ภาพก่อนหน้า" onClick={() => setOpen((open + cards.length - 1) % cards.length)}>‹</button>
              <span>{open + 1}/{cards.length}</span>
              <button className="secondary" aria-label="ภาพถัดไป" onClick={() => setOpen((open + 1) % cards.length)}>›</button>
            </div>
            {action && onChoose && (
              <button className="block" disabled={blocked.includes(shown)} onClick={() => { onChoose(shown); setOpen(null); }}>
                {blocked.includes(shown) ? 'ใบนี้ของคุณเอง' : chosen.includes(shown) ? '✓ เลือกใบนี้อยู่' : action}
              </button>
            )}
            <button className="ghost" onClick={() => setOpen(null)}>ปิด</button>
          </div>
        </div>
      )}
    </>
  );
}

const lateJoiner = <div className="card center muted">รอบนี้เริ่มไปแล้ว รอเล่นรอบหน้านะ</div>;

function ClueCard({ state, children }: { state: DreamState; children?: React.ReactNode }) {
  const teller = state.players.find((p) => p.id === state.tellerId);
  return (
    <div className="card center clue-card">
      <div className="clue-by">
        {teller && <Avatar p={teller} />}
        <span><b>{state.tellerName}</b> ใบ้ว่า</span>
      </div>
      <div className="clue">“{state.clue}”</div>
      {children && <div className="muted small">{children}</div>}
    </div>
  );
}

// ---------------- The storyteller's hint ----------------

function Clue({ state, send, isHost, deadline }: PageProps & { deadline: number | null }) {
  const [card, setCard] = useState<number>();
  const [text, setText] = useState('');
  const mine = state.tellerId === state.you;
  const teller = state.players.find((p) => p.id === state.tellerId);

  return (
    <>
      <Timer deadline={deadline} total={150_000} />
      {mine ? (
        <>
          <div className="card center">
            <div className="big-emoji">🌙</div>
            <h2 style={{ margin: 0 }}>ตานี้คุณเป็นคนใบ้!</h2>
            <div className="muted small">เลือกหนึ่งภาพ แล้วใบ้ให้มีคนทายถูกบ้าง แต่ไม่ใช่ทุกคน</div>
          </div>
          <CardGrid cards={state.hand} fresh={state.newCard} chosen={card ? [card] : []} action="ใช้ใบนี้" onChoose={setCard} />
          <form className="card stack" onSubmit={(e) => { e.preventDefault(); if (card && text.trim()) send('tell', { card, clue: text }); }}>
            <label className="small muted" htmlFor="clue">คำใบ้</label>
            <input id="clue" type="text" maxLength={80} value={text} placeholder="คำเดียวหรือทั้งประโยคก็ได้" onChange={(e) => setText(e.target.value)} autoComplete="off" />
            <button className="block" disabled={!card || !text.trim()}>{!card ? 'เลือกภาพก่อน' : !text.trim() ? 'พิมพ์คำใบ้ก่อน' : 'ใบ้เลย'}</button>
          </form>
        </>
      ) : (
        <>
          <div className="card center">
            {teller && <div className="teller"><Avatar p={teller} /></div>}
            <h2 style={{ margin: 0 }}><span className="prompt-name">{state.tellerName}</span> กำลังคิดคำใบ้</h2>
            <div className="muted small">ระหว่างนี้ดูภาพในมือของคุณไปก่อน แตะเพื่อขยาย</div>
          </div>
          {state.hand.length > 0 ? <CardGrid cards={state.hand} fresh={state.newCard} /> : lateJoiner}
          {isHost && <button className="secondary" onClick={() => send('advance')}>ข้ามคนใบ้คนนี้</button>}
        </>
      )}
    </>
  );
}

// ---------------- Everyone else slips in a card ----------------

function Pick({ state, send, isHost, deadline }: PageProps & { deadline: number | null }) {
  const mine = state.tellerId === state.you;
  const others = state.playing.filter((id) => id !== state.tellerId);

  return (
    <>
      <Timer deadline={deadline} total={90_000} />
      <ClueCard state={state}>
        {mine ? 'เพื่อน ๆ กำลังเลือกภาพมาหลอก' : 'เลือกภาพของคุณ 1 ใบที่เข้ากับคำใบ้มาหลอกเพื่อน'}
      </ClueCard>
      {mine && state.myCard && <div className="dream-own"><img src={picture(state.myCard)} alt="ภาพที่คุณใบ้" /></div>}
      {!mine && (state.hand.length > 0 ? (
        <>
          <CardGrid cards={state.hand} fresh={state.newCard} chosen={state.myCard ? [state.myCard] : []} action="วางใบนี้หลอกเพื่อน" onChoose={(card) => send('pick', { card })} />
          <div className="center muted small">
            {!state.myCard ? 'แตะภาพเพื่อขยายและเลือก' : 'วางแล้ว ยังเปลี่ยนใจได้ถ้าเพื่อนยังเลือกไม่ครบ'}
          </div>
        </>
      ) : lateJoiner)}
      <Waiting players={state.players} done={(p) => p.submitted} label="คนวางภาพแล้ว" only={others} />
      {isHost && <button className="secondary" onClick={() => send('advance')}>ไม่รอแล้ว สุ่มภาพให้คนที่ยังไม่เลือก</button>}
    </>
  );
}

// ---------------- Which one is the storyteller's? ----------------

function Find({ state, send, isHost, deadline }: PageProps & { deadline: number | null }) {
  const mine = state.tellerId === state.you;
  const table = state.table ?? [];
  const playing = state.playing.includes(state.you);
  return (
    <>
      <Timer deadline={deadline} total={75_000} />
      <ClueCard state={state}>
        {mine ? 'ทำหน้านิ่ง ๆ ไว้ อย่าให้ใครรู้ว่าใบไหน' : !playing ? 'รอบนี้คุณไม่ได้เล่น รอดูผลนะ' : state.myVote ? 'ทายแล้ว ยังเปลี่ยนใจได้นะ' : `ภาพไหนเป็นของ ${state.tellerName}`}
      </ClueCard>
      <CardGrid
        numbered
        cards={table.map((t) => t.card)}
        chosen={state.myVote ? [state.myVote] : []}
        blocked={table.filter((t) => t.mine).map((t) => t.card)}
        action={mine || !playing ? undefined : 'ทายใบนี้'}
        onChoose={(card) => send('vote', { optionId: String(card) })}
      />
      <Waiting players={state.players} done={(p) => p.voted} label="คนทายแล้ว" only={state.playing.filter((id) => id !== state.tellerId)} />
      {isHost && <button className="secondary" onClick={() => send('advance')}>เฉลยเลย</button>}
    </>
  );
}

// ---------------- Result ----------------

function Result({ state, send, isHost }: PageProps) {
  const table = state.table ?? [];
  const votes = table.reduce((n, t) => n + (t.voters?.length ?? 0), 0);
  const truth = table.find((t) => t.ownerId === state.tellerId);
  const found = truth?.voters?.length ?? 0;
  const name = (id: string) => state.players.find((p) => p.id === id)?.name;
  const enough = state.players.filter((p) => p.connected).length >= 3;
  const last = state.round >= state.totalRounds || !enough;

  useEffect(() => {
    if (state.skipped) return;
    const won = (state.gained?.[state.you] ?? 0) > 0;
    const t = setTimeout(() => (won ? sfx.win() : sfx.lose()), 300);
    return () => clearTimeout(t);
    // once per round: the page is remounted for every result
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [emoji, title, detail] = state.skipped
    ? ['⏭️', 'ข้ามรอบนี้', 'รอบนี้ไม่มีใครได้คะแนน']
    : votes === 0
      ? ['🤷', 'ไม่มีใครทายเลย', 'รอบนี้ไม่มีใครได้คะแนน']
      : found === 0
        ? ['🌫️', 'ไม่มีใครทายถูก!', `ใบ้ยากไป ${state.tellerName} ไม่ได้คะแนน`]
        : found === votes
          ? ['💡', 'ทายถูกกันหมด!', `ใบ้ง่ายไป ${state.tellerName} ไม่ได้คะแนน`]
          : ['🌟', 'ใบ้ได้พอดี!', `ทายถูก ${found} จาก ${votes} คน`];

  return (
    <>
      <div className="card center">
        <div className="big-emoji trophy">{emoji}</div>
        <h2 className="winner" style={{ fontSize: 28 }}>{title}</h2>
        <div className="muted">{detail}</div>
        {state.clue && !state.skipped && <div className="clue" style={{ marginTop: 10 }}>“{state.clue}”</div>}
      </div>
      {table.length > 0 && (
        <div className="dream-results">
          {[...table].sort((a, b) => Number(b === truth) - Number(a === truth) || (b.voters?.length ?? 0) - (a.voters?.length ?? 0)).map((t) => {
            const owner = state.players.find((p) => p.id === t.ownerId);
            return (
              <div key={t.card} className={`dream-result ${t === truth ? 'truth' : ''}`}>
                <img src={picture(t.card)} alt={`ภาพของ ${t.ownerName}`} />
                <div className="dream-owner">{owner && <Avatar p={owner} />}<b>{t.ownerName}</b></div>
                {t === truth && <span className="dream-truth">ภาพของคนใบ้</span>}
                <div className="small muted">{t.voters?.length ? `ทายโดย ${t.voters.map(name).filter(Boolean).join(', ')}` : 'ไม่มีใครเลือก'}</div>
              </div>
            );
          })}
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

function DreamFinal({ state, send, isHost }: PageProps) {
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
