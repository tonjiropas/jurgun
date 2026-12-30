'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Card, ClientState, Mode, PublicPlayer, RevealOption, VoteOption } from '@/lib/types';
import { NAME } from '@/lib/tease';
import { AnimatedScores, Avatar, calm, LobbyTop, Podium, ScoreList, signed, Timer, Waiting, type Send } from './shared';
import { awardNames, drawSummary } from './summary';
import { sfx } from './sound';

/** รู้จักเพื่อน and ละลายพฤติกรรม are the same game with different questions. */
const isFriendsMode = (state: ClientState) => state.settings.mode === 'friends' || state.settings.mode === 'icebreak';

/** The mode picker, in the order shown. */
const MODE_BUTTONS: [mode: Mode, emoji: string, name: string][] = [
  ['friends', '🫶', 'รู้จักเพื่อน'],
  ['tease', '😜', 'แซวเพื่อน'],
  ['icebreak', '🧊', 'ละลายพฤติกรรม'],
  ['odd', '🤪', 'คำถามแปลก'],
  ['fun', '🥳', 'คำถามสนุก'],
  ['joke', '🤣', 'คำถามตลก'],
  ['classic', '🎭', 'คลาสสิก'],
];
const modeEmoji = (mode: Mode) => MODE_BUTTONS.find(([m]) => m === mode)?.[1];

/** แซวเพื่อน, คำถามแปลก, คำถามสนุก and คำถามตลก: no right answer, everyone votes for a favourite. */
const isVotingMode = (state: ClientState) => ['tease', 'odd', 'fun', 'joke'].includes(state.settings.mode);

export function HowToPlay({ mode }: { mode?: Mode }) {
  if (mode === 'tease' || mode === 'odd' || mode === 'fun' || mode === 'joke') {
    return (
      <details className="card small">
        <summary style={{ fontWeight: 800, cursor: 'pointer' }}>วิธีเล่น</summary>
        <ol className="muted" style={{ paddingLeft: 20, lineHeight: 1.6 }}>
          {mode === 'tease' ? (
            <>
              <li>แต่ละตามีคำถามเกี่ยวกับเพื่อนหนึ่งคนในห้อง ผลัดกันโดนแซวจนครบ</li>
              <li>ทุกคนแต่งคำตอบขำ ๆ รวมถึงคนที่โดนแซวด้วย ไม่มีคำตอบที่ถูกหรือผิด</li>
            </>
          ) : (
            <>
              <li>ทุกคนได้{mode === 'joke' ? 'มุกที่เว้นช่องว่างไว้' : mode === 'odd' ? 'คำถามหลุดโลก' : 'คำถามฮา ๆ ในชีวิตประจำวัน'}ข้อเดียวกัน ในคำถามมีชื่อเพื่อนหนึ่งคน ผลัดกันเป็นตัวเอก</li>
              <li>{mode === 'joke' ? 'เติมช่องว่างให้ฮาที่สุด' : 'ตอบให้ฮาหรือแปลกที่สุด'} ไม่มีคำตอบที่ถูกหรือผิด</li>
            </>
          )}
          <li>คำตอบขึ้นมาโดยไม่บอกว่าใครเขียน โหวตข้อที่ชอบที่สุด (โหวตของตัวเองไม่ได้)</li>
          <li>เฉลยว่าใครเขียน คนเขียนได้ <b>+500</b> ต่อหนึ่งโหวต</li>
        </ol>
      </details>
    );
  }
  return (
    <details className="card small">
      <summary style={{ fontWeight: 800, cursor: 'pointer' }}>วิธีเล่น</summary>
      <ol className="muted" style={{ paddingLeft: 20, lineHeight: 1.6 }}>
        <li>ทุกคนจะเห็นคำถามแปลก ๆ ที่มีช่องว่างเหมือนกัน</li>
        <li>แอบแต่งคำตอบหลอกที่ฟังดูเหมือนจริง</li>
        <li>คำตอบหลอกทั้งหมดจะถูกปนกับคำตอบจริง โหวตข้อที่คิดว่าจริง</li>
        <li>ตอบถูก: <b>+1000</b> เพื่อนหลงเชื่อคำตอบหลอกของคุณ คนละ <b>+500</b></li>
        <li>ทุกคนมีการ์ดพิเศษ 2 ใบ ใช้ได้ใบละครั้งต่อเกมตอนโหวต: <b>✂️ ตัดตัวหลอก</b> ตัดคำตอบผิดออกหนึ่งข้อ และ <b>🎲 เดิมพันสองเท่า</b> ทายถูกได้ +2000 ทายผิดเสีย 1000</li>
        {!mode && <li>ในห้องรอเลือกโหมดได้: <b>รู้จักเพื่อน</b> <b>แซวเพื่อน</b> <b>ละลายพฤติกรรม</b> <b>คำถามแปลก</b> <b>คำถามสนุก</b> <b>คำถามตลก</b> หรือ <b>คลาสสิก</b></li>}
      </ol>
    </details>
  );
}

// ---------------- Room ----------------

export function JurgunRoom({ state, send, deadline }: { state: ClientState; send: Send; deadline: number | null }) {
  const isHost = state.hostId === state.you;
  const byId = useMemo(() => new Map(state.players.map((p) => [p.id, p])), [state.players]);
  const amRoundHost =
    isFriendsMode(state) && state.subjectId === state.you && ['answer', 'vote', 'reveal'].includes(state.phase);

  useLayoutEffect(() => {
    document.body.classList.toggle('is-round-host', amRoundHost);
    if (amRoundHost && state.phase === 'answer' && !state.myAnswer) navigator.vibrate?.([120, 80, 120]);
  }, [amRoundHost, state.phase, state.round, state.myAnswer]);

  useEffect(() => () => document.body.classList.remove('is-round-host'), []);

  return (
    <>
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

      <div className="page" key={`${state.phase}-${state.round}`}>
      {state.phase === 'lobby' && <Lobby state={state} send={send} isHost={isHost} />}
      {state.phase === 'answer' && <AnswerPhase state={state} send={send} deadline={deadline} isHost={isHost} />}
      {state.phase === 'vote' && <VotePhase state={state} send={send} deadline={deadline} isHost={isHost} />}
      {state.phase === 'reveal' && <Reveal state={state} byId={byId} send={send} isHost={isHost} />}
      {state.phase === 'scores' && <Scores state={state} send={send} isHost={isHost} />}
      {state.phase === 'final' && <Final state={state} send={send} isHost={isHost} />}
      </div>
    </>
  );
}

/** Classic questions mark their key word *like this*; it gets the same highlight as a name. */
const highlight = (text: string) => text.split('*').map((t, i) => (i % 2 ? <b key={i} className="prompt-name">{t}</b> : t));

function Prompt({ state }: { state: ClientState }) {
  const subject = state.players.find((p) => p.id === state.subjectId);
  const target = state.players.find((p) => p.id === state.targetId);
  const parts = (state.prompt ?? '').split(/_{3,}/);
  return (
    <div>
      {state.pic && <div className="question-pic" aria-hidden="true">{state.pic}</div>}
      {state.deckName && <div className="deck-label">{state.deckName}</div>}
      {isFriendsMode(state) && state.subjectId && (
        <div className="subject-line">
          <span>👑 Host ตานี้</span>
          <div className="subject-name" style={{ borderColor: subject?.color }}>
            {subject && <Avatar p={subject} />}
            <b>{subject?.name ?? '?'}</b>
            {state.subjectId === state.you && <span className="subject-you">(คุณ)</span>}
          </div>
        </div>
      )}
      {isVotingMode(state) && state.targetName && (
        <div className="subject-line">
          <span>{state.settings.mode === 'tease' ? '😜 ตานี้แซว' : `${modeEmoji(state.settings.mode)} ตานี้ตัวเอกคือ`}</span>
          <div className="subject-name" style={{ borderColor: target?.color ?? '#fff' }}>
            {target && <Avatar p={target} />}
            <b>{state.targetName}</b>
            {state.targetId === state.you && <span className="subject-you">(คุณ)</span>}
          </div>
        </div>
      )}
      <p className="prompt">
        {state.settings.mode !== 'classic' && `${state.round}. `}
        {parts.map((part, i) => (
          <span key={i}>
            {part.split(NAME).map((text, j) => (
              <span key={j}>{j > 0 && <b className="prompt-name">{state.targetName}</b>}{highlight(text)}</span>
            ))}
            {i < parts.length - 1 && <span className="blank">_____</span>}
          </span>
        ))}
      </p>
    </div>
  );
}

// ---------------- Lobby ----------------

function Lobby({ state, send, isHost }: { state: ClientState; send: Send; isHost: boolean }) {
  const toggleDeck = (id: string) => {
    const on = state.settings.decks.includes(id);
    const decks = on ? state.settings.decks.filter((d) => d !== id) : [...state.settings.decks, id];
    send('settings', { decks });
  };

  const active = state.players.filter((p) => p.connected).length;
  const needed = isVotingMode(state) ? 3 : 2;

  return (
    <>
      <LobbyTop state={state} send={send} isHost={isHost} />

      <div className="card">
        <h2>โหมดเกม</h2>
        <div className="mode-toggle">
          {MODE_BUTTONS.map(([mode, emoji, name]) => (
            <button key={mode} className={state.settings.mode === mode ? 'on' : ''} disabled={!isHost} onClick={() => send('settings', { mode })}><span>{emoji}</span>{name}</button>
          ))}
        </div>
        <p className="muted small" style={{ marginBottom: 0 }}>
          {state.settings.mode === 'classic'
            ? 'ทุกคนแต่งคำตอบหลอกให้คำถามความรู้แปลก ๆ แล้วทายว่าข้อไหนจริง'
            : state.settings.mode === 'tease'
            ? 'คำถามแต่ละข้อมีชื่อเพื่อนในห้องหนึ่งคน ทุกคนแต่งคำตอบแซว แล้วโหวตข้อที่ชอบที่สุดโดยยังไม่รู้ว่าใครเขียน'
            : state.settings.mode === 'joke'
            ? 'มุกที่เล่าค้างไว้ โดยมีเพื่อนในห้องเป็นตัวเอก ทุกคนเติมช่องว่างให้ฮาที่สุด แล้วโหวตข้อที่ชอบที่สุดโดยยังไม่รู้ว่าใครเขียน'
            : state.settings.mode === 'fun'
            ? 'เรื่องฮาในชีวิตประจำวัน โดยมีเพื่อนในห้องเป็นตัวเอก ทุกคนตอบข้อเดียวกัน แล้วโหวตข้อที่ชอบที่สุดโดยยังไม่รู้ว่าใครเขียน'
            : state.settings.mode === 'odd'
            ? 'คำถามหลุดโลกที่มีเพื่อนในห้องเป็นตัวเอก ทุกคนตอบข้อเดียวกัน ตอบให้ฮาที่สุด แล้วโหวตข้อที่ชอบที่สุดโดยยังไม่รู้ว่าใครเขียน'
            : state.settings.mode === 'icebreak'
            ? 'คำถามเบา ๆ สำหรับกลุ่มที่เพิ่งรู้จักกัน ผลัดกันเป็น host ตอบเรื่องตัวเองตามจริง คนอื่นแต่งคำตอบหลอก แล้วทายว่าข้อไหนคือคำตอบของ host'
            : 'ผลัดกันเป็น host ทีละคน host ตอบคำถามเกี่ยวกับตัวเองตามจริง คนอื่นแต่งคำตอบหลอก (มีบอทช่วยหลอกอีกข้อ) แล้วทายว่าข้อไหนคือคำตอบของ host'}
        </p>
      </div>

      {state.settings.mode === 'tease' || isFriendsMode(state) ? (
      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <b>{state.settings.mode === 'tease' ? 'โดนแซวคนละกี่ข้อ' : 'จำนวนตาต่อคน'}</b>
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
        {state.settings.mode === 'classic' && <>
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
        </>}
        <div className="row" style={{ marginTop: state.settings.mode === 'classic' ? 14 : 0, justifyContent: 'space-between' }}>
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
        <button className="pink block" disabled={active < needed} onClick={() => send('start')}>
          {active < needed ? (needed > 2 ? `รอผู้เล่นอย่างน้อย ${needed} คน…` : 'รอผู้เล่น…') : `เริ่มเกม (${active} คน)`}
        </button>
      ) : (
        <p className="center muted">รอหัวห้องเริ่มเกม…</p>
      )}
      <HowToPlay mode={state.settings.mode} />
    </>
  );
}

// ---------------- Answer ----------------

function AnswerPhase({ state, send, deadline, isHost }: { state: ClientState; send: Send; deadline: number | null; isHost: boolean }) {
  const [text, setText] = useState('');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const submitted = !!state.myAnswer && !editing;
  const friends = isFriendsMode(state);
  const isSubject = friends && state.subjectId === state.you;
  const subject = state.players.find((p) => p.id === state.subjectId);
  const subjectDone = !!subject?.submitted;
  const voting = isVotingMode(state);
  const target = state.players.find((p) => p.id === state.targetId);
  const nobodyYet = voting && !state.players.some((p) => p.submitted);
  const star = friends ? subject : target;
  // introduce the host when the question starts, not when someone reloads halfway through
  const [intro, setIntro] = useState(() => !!star && !!deadline && deadline - Date.now() > 86_000 && !calm());
  const endIntro = useCallback(() => {
    setIntro(false);
    if (!isSubject) document.getElementById('fake')?.focus({ preventScroll: true });
  }, [isSubject]);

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
      {intro && star && (
        <HostIntro
          subject={star}
          label={voting && state.settings.mode !== 'tease' ? `${modeEmoji(state.settings.mode)} ${star.id === state.you ? 'ตานี้ตัวเอกคือคุณ!' : 'ตานี้ตัวเอกคือ'}` : voting ? (star.id === state.you ? '😜 ตานี้โดนแซวคือคุณ!' : '😜 ตานี้แซว') : isSubject ? '👑 ตานี้คุณคือ HOST!' : '👑 Host ตานี้'}
          onDone={endIntro}
        />
      )}
      <Timer deadline={deadline} total={90_000} />
      {friends && !deadline && !subjectDone && <div className="center muted small">หมดเวลาแล้ว รอ {subject?.name} พิมพ์คำตอบจริง…</div>}
      <div className="card"><Prompt state={state} /></div>
      {submitted ? (
        <div className="card center stack">
          <div className="big-emoji">{isSubject ? '🙋' : voting ? modeEmoji(state.settings.mode) : '🤫'}</div>
          <div>{isSubject ? 'คำตอบจริงของคุณ' : voting ? 'คำตอบของคุณ' : 'คำตอบหลอกของคุณ'}: <b>“{state.myAnswer}”</b></div>
          <button className="ghost" onClick={() => { setText(state.myAnswer ?? ''); setEditing(true); }}>แก้ไข</button>
        </div>
      ) : (
        <form className="card stack" onSubmit={submit}>
          <label className="small muted" htmlFor="fake">
            {isSubject
              ? 'คุณคือ host ตานี้ ตอบตามจริงเลย เพื่อน ๆ ต้องทายให้ถูกว่าข้อไหนคือคำตอบของคุณ'
              : friends
                ? `แต่งคำตอบที่ฟังดูเหมือน ${subject?.name ?? 'host'} ตอบเอง เพื่อหลอกเพื่อน ๆ`
                : voting
                  ? state.settings.mode !== 'tease'
                    ? `${state.settings.mode === 'joke' ? 'เติมช่องว่างให้ฮาที่สุด' : 'ตอบให้ฮาที่สุด'} ไม่มีใครรู้ว่าใครเขียนจนกว่าจะโหวตเสร็จ`
                    : state.targetId === state.you
                    ? 'ข้อนี้ถามถึงคุณ แซวตัวเองให้เพื่อนขำได้เลย'
                    : `แต่งคำตอบแซว ${state.targetName ?? 'เพื่อน'} ให้ขำที่สุด ไม่มีใครรู้ว่าใครเขียนจนกว่าจะโหวตเสร็จ`
                  : 'แต่งคำตอบหลอกให้ฟังดูเหมือนจริง'}
          </label>
          <input id="fake" type="text" maxLength={60} value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" autoFocus={!isSubject && !intro} />
          <button className="block" disabled={busy || !text.trim()}>ส่งคำตอบ</button>
        </form>
      )}
      <Waiting players={state.players} done={(p) => p.submitted} label="คนส่งคำตอบแล้ว" />
      {isHost && (
        <button className="secondary" onClick={() => send('advance')}>
          {(friends && !subjectDone) || nobodyYet ? 'ข้ามคำถามนี้' : 'ข้ามไปโหวต'}
        </button>
      )}
    </>
  );
}

/** The round's host pops up mid-screen, then their photo and name fly into the badge above the question. */
function HostIntro({ subject, label: text, onDone }: { subject: PublicPlayer; label: string; onDone: () => void }) {
  const back = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLDivElement>(null);
  const photo = useRef<HTMLDivElement>(null);
  const name = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  done.current = onDone;

  useLayoutEffect(() => {
    const badge = document.querySelector<HTMLElement>('.subject-name');
    const toPhoto = badge?.querySelector('.avatar');
    const toName = badge?.querySelector('b');
    if (!badge || !toPhoto || !toName) return done.current();
    badge.style.visibility = 'hidden';

    const popIn = (el: HTMLElement, delay: number) =>
      el.animate(
        [{ transform: 'scale(0.2)', opacity: 0 }, { transform: 'scale(1.12)', opacity: 1, offset: 0.65 }, { transform: 'none', opacity: 1 }],
        { duration: 450, delay, easing: 'ease-out', fill: 'backwards' },
      );
    popIn(photo.current!, 280);
    popIn(label.current!, 380);
    popIn(name.current!, 450);
    const sound = setTimeout(() => sfx.host(), 300);

    const flyTo = (el: HTMLElement, target: Element) => {
      const a = el.getBoundingClientRect();
      const b = target.getBoundingClientRect();
      const x = b.left + b.width / 2 - (a.left + a.width / 2);
      const y = b.top + b.height / 2 - (a.top + a.height / 2);
      return el.animate([{ transform: 'none' }, { transform: `translate(${x}px, ${y}px) scale(${b.height / a.height})` }], {
        duration: 420, easing: 'cubic-bezier(0.5, 0, 0.2, 1)', fill: 'forwards',
      });
    };
    const land = setTimeout(() => {
      const fade = { duration: 380, fill: 'forwards' } as const;
      back.current!.animate([{ opacity: 1 }, { opacity: 0 }], fade);
      label.current!.animate([{ opacity: 1 }, { opacity: 0 }], fade);
      flyTo(name.current!, toName);
      flyTo(photo.current!, toPhoto).onfinish = () => {
        badge.style.visibility = '';
        badge.animate([{ transform: 'scale(1.08)' }, { transform: 'none' }], { duration: 180, easing: 'ease-out' });
        done.current();
      };
    }, 1650);

    return () => {
      clearTimeout(sound);
      clearTimeout(land);
      badge.style.visibility = '';
    };
  }, []);

  return (
    <div className="host-intro" onClick={onDone}>
      <div ref={back} className="host-intro-back" />
      <div ref={label} className="host-intro-label">{text}</div>
      <div ref={photo} className="host-intro-photo"><Avatar p={subject} /></div>
      <div ref={name} className="host-intro-name">{subject.name}</div>
    </div>
  );
}

// ---------------- Vote ----------------

function VotePhase({ state, send, deadline, isHost }: { state: ClientState; send: Send; deadline: number | null; isHost: boolean }) {
  const canVote = !state.voters || state.voters.includes(state.you);
  const voting = isVotingMode(state);
  return (
    <>
      <Timer deadline={deadline} total={45_000} />
      <div className="card"><Prompt state={state} /></div>
      <div className="small muted center">
        {!canVote
          ? state.subjectId === state.you
            ? 'คุณคือ host ตานี้ รอดูว่าเพื่อน ๆ จะทายถูกไหม'
            : voting
            ? 'ตานี้ไม่มีคำตอบของคนอื่นให้โหวต'
            : 'คุณตอบตรงกับ host เป๊ะ! ได้ +1000 ไปเลย'
          : state.myVote
            ? 'โหวตแล้ว ยังเปลี่ยนใจได้นะ'
            : isFriendsMode(state)
              ? `ข้อไหนคือคำตอบของ ${state.players.find((p) => p.id === state.subjectId)?.name}?`
              : voting
              ? 'ชอบข้อไหนที่สุด? ยังไม่บอกว่าใครเขียน'
              : 'ข้อไหนคือคำตอบจริง?'}
      </div>
      <div className="stack">
        {state.options?.map((o, i, all) => (
          <VoteButton
            key={o.id}
            o={o}
            delay={180 + i * Math.min(60, 360 / all.length)}
            picked={state.myVote === o.id}
            canVote={canVote}
            onVote={() => send('vote', { optionId: o.id })}
          />
        ))}
      </div>
      {canVote && !voting && <Cards state={state} send={send} />}
      <Waiting players={state.players} done={(p) => p.voted} label="คนโหวตแล้ว" only={state.voters} />
      {isHost && <button className="secondary" onClick={() => send('advance')}>{voting ? 'ดูผลเลย' : 'เฉลยเลย'}</button>}
    </>
  );
}

const CUT_MS = 950;

function VoteButton({ o, delay, picked, canVote, onVote }: { o: VoteOption; delay: number; picked: boolean; canVote: boolean; onVote: () => void }) {
  const [stage, setStage] = useState<'here' | 'cutting' | 'gone'>(o.cut ? 'gone' : 'here');
  const box = useRef<HTMLDivElement>(null);
  const height = useRef(0);
  const button = useRef<HTMLButtonElement>(null);

  // the "cut" card: scissors cross the answer, the halves fall, and the list closes up
  useEffect(() => {
    if (!o.cut || stage === 'gone') return;
    if (calm()) return setStage('gone');
    height.current = button.current?.offsetHeight ?? 60;
    setStage('cutting');
    sfx.cut();
    const t = setTimeout(() => setStage('gone'), CUT_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [o.cut]);

  useLayoutEffect(() => {
    if (stage !== 'cutting') return;
    const h = `${height.current}px`;
    box.current?.animate(
      [{ height: h, marginBottom: '0px' }, { height: h, marginBottom: '0px', offset: 0.72 }, { height: '0px', marginBottom: '-10px' }],
      { duration: CUT_MS, easing: 'ease-out', fill: 'forwards' },
    );
  }, [stage]);

  if (stage === 'gone') return null;
  if (stage === 'cutting') {
    return (
      <div ref={box} className="cut-box" style={{ height: height.current }} aria-hidden="true">
        <div className="option cut-half left">{o.text}</div>
        <div className="option cut-half right">{o.text}</div>
        <span className="cut-scissors">✂️</span>
      </div>
    );
  }
  return (
    <button
      ref={button}
      className={`option option-in ${o.mine ? 'mine' : ''} ${picked ? 'picked' : ''}`}
      style={{ animationDelay: `${delay}ms` }}
      disabled={o.mine || o.cut || !canVote}
      onClick={onVote}
    >
      {o.text} {o.mine && <span className="small">(ของคุณ)</span>}
    </button>
  );
}

function Cards({ state, send }: { state: ClientState; send: Send }) {
  const [busy, setBusy] = useState(false);
  const play = async (card: Card) => {
    setBusy(true);
    const ack = await send('card', { card });
    setBusy(false);
    if (ack.ok && card === 'bet') (state.myBet ? sfx.pop : sfx.dice)();
  };
  const { cut, bet } = state.myCards;
  return (
    <div className="power-cards">
      <button className="power-card" disabled={busy || !cut} onClick={() => play('cut')}>
        <span className="power-count">{cut ? 1 : 0}/1</span>
        <span className="power-emoji">✂️</span>
        <b>ตัดตัวหลอก</b>
        <span className="power-desc">{cut ? 'ตัดคำตอบผิด 1 ข้อ' : 'ใช้ไปแล้ว'}</span>
      </button>
      <button className={`power-card ${state.myBet ? 'on' : ''}`} aria-pressed={!!state.myBet} disabled={busy || !bet} onClick={() => play('bet')}>
        <span className="power-count">{bet && !state.myBet ? 1 : 0}/1</span>
        <span className="power-emoji">🎲</span>
        <b>เดิมพันสองเท่า</b>
        <span className="power-desc">{!bet ? 'ใช้ไปแล้ว' : state.myBet ? 'วางเดิมพันแล้ว แตะเพื่อยกเลิก' : 'ถูก +2000 ผิด −1000'}</span>
      </button>
    </div>
  );
}

// ---------------- Reveal ----------------

function Reveal({ state, byId, send, isHost }: { state: ClientState; byId: Map<string, PublicPlayer>; send: Send; isHost: boolean }) {
  const names = (ids: string[]) => ids.map((id) => (id === 'bot' ? '🤖 บอท' : byId.get(id)?.name ?? 'ใครสักคน')).join(', ');
  const friends = isFriendsMode(state);
  const isSubject = friends && state.subjectId === state.you;
  const matched = state.matched ?? [];
  const iMatched = matched.includes(state.you);
  const truth = state.reveal?.find((r) => r.isTruth);
  const gotIt = truth && state.myVote === truth.id;
  const fooledBy = state.reveal?.find((r) => r.id === state.myVote && !r.isTruth);
  const myGain = state.gained?.[state.you] ?? 0;
  const voting = isVotingMode(state);
  const mine = voting ? state.reveal?.find((r) => r.authors.includes(state.you)) : undefined;
  const iBet = !!state.bets?.includes(state.you);
  const voterNames = (ids: string[]) => ids.map((id) => names([id]) + (state.bets?.includes(id) ? ' 🎲' : '')).join(', ');
  const items = state.reveal ?? [];
  const stepDelay = 0.9;

  // play a sound as each answer pops in, then the personal result
  useEffect(() => {
    const timers = items.map((r, i) => setTimeout(() => (r.isTruth || r.top ? sfx.revealTruth() : sfx.revealFake()), i * stepDelay * 1000 + 150));
    timers.push(
      setTimeout(() => {
        if (isSubject || iMatched || gotIt || mine?.top) sfx.win();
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
          <div key={r.id} className={`reveal-item reveal-row ${r.isTruth ? 'truth' : r.top ? 'top' : ''}`} style={{ animationDelay: `${i * stepDelay}s` }}>
            <div className="reveal-text">
            <div className="answer">{r.text}</div>
            <div className="meta">
              {voting ? <><span className={`tag ${r.top ? 'top' : 'lie'}`}>{r.top && '🏆 '}เขียนโดย {names(r.authors) || '?'}</span>{r.top && <span className="tag top">ขวัญใจตานี้</span>}</> : r.isTruth ? <span className="tag truth">{friends ? `คำตอบจริงของ ${names([state.subjectId ?? ''])}` : 'คำตอบจริง'}</span> : <span className="tag lie">หลอกโดย {names(r.authors) || '?'}</span>}
              {r.voters.length > 0 ? <span>{voting ? `${r.voters.length} โหวต: ` : 'คนที่เลือก: '}{voterNames(r.voters)}</span> : <span>{voting ? 'ยังไม่มีใครโหวต' : 'ไม่มีใครเลือก'}</span>}
            </div>
            </div>
            <Reactions option={r} send={send} canReact={!(r.authors.includes(state.you) || (r.isTruth && isSubject))} />
          </div>
        ))}
      </div>
      <div className="card center reveal-item" style={{ animationDelay: `${items.length * stepDelay}s` }}>
        {matched.length > 0 && <div className="small muted" style={{ marginBottom: 8 }}>ตอบตรงกับ host เป๊ะ: {names(matched)} (+1000)</div>}
        <div className="big-emoji">{voting ? (mine?.top ? '🏆' : mine?.voters.length ? '😂' : mine ? '😶' : '🤷') : isSubject ? '🙋' : iMatched || gotIt ? '🎯' : fooledBy ? '🙈' : '🤷'}</div>
        <div style={{ fontWeight: 800, fontSize: 20 }}>
          {voting
            ? !mine
              ? 'ตานี้คุณไม่ได้ส่งคำตอบ'
              : mine.voters.length
                ? `${mine.top ? 'มุกคุณเด็ดสุดในตานี้!' : 'มีคนชอบมุกคุณ!'} ได้ ${mine.voters.length} โหวต`
                : 'มุกนี้ยังไม่โดน ตาหน้าเอาใหม่'
            : isSubject
            ? `เพื่อนทายถูก ${truth?.voters.length ?? 0} คน`
            : iMatched
              ? 'คุณตอบตรงกับ host เป๊ะ!'
              : gotIt
                ? 'คุณเจอคำตอบจริง!'
                : fooledBy
                  ? `โดน ${names(fooledBy.authors)} หลอกซะแล้ว!`
                  : 'คุณไม่ได้โหวต'}
        </div>
        {iBet && <div style={{ fontWeight: 700 }}>🎲 {gotIt ? 'เดิมพันสำเร็จ ได้สองเท่า!' : 'แพ้เดิมพัน เสีย 1000'}</div>}
        <div className="muted">{signed(myGain)} คะแนนในรอบนี้</div>
      </div>
      {isHost ? (
        <button className="block" onClick={() => send('advance')}>{state.round >= state.totalRounds ? 'ดูผลสุดท้าย' : 'ดูคะแนน'}</button>
      ) : (
        <p className="center muted small">รอหัวห้องไปต่อ…</p>
      )}
    </>
  );
}

function LikeIcon() {
  return (
    <svg className="like-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="2" y="10.4" width="4.6" height="10.8" rx="1.3" />
      <path d="M8.4 11 12 3.5c.4-.8 1.2-1.2 2-1 1.4.4 2.1 1.8 1.8 3.2L15.1 9h4.5c1.5 0 2.7 1.4 2.4 2.9l-1.4 7c-.3 1.4-1.5 2.3-2.8 2.3h-7.2c-1.2 0-2.2-1-2.2-2.2Z" />
    </svg>
  );
}

function Reactions({ option, send, canReact }: { option: RevealOption; send: Send; canReact: boolean }) {
  const [floats, setFloats] = useState<{ id: number }[]>([]);
  const prev = useRef<Record<string, number> | null>(null);

  // float an emoji up whenever its count goes up (from anyone)
  useEffect(() => {
    const now = Object.fromEntries(option.reactions.map((r) => [r.emoji, r.count]));
    if (prev.current) {
      for (const r of option.reactions) {
        if (r.count > (prev.current[r.emoji] ?? 0)) {
          const id = Math.random();
          setFloats((f) => [...f, { id }]);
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
          aria-label={`ถูกใจ ${r.count}`}
          aria-pressed={r.mine}
          onClick={() => send('react', { optionId: option.id, emoji: r.emoji })}
        >
          <LikeIcon />
          {r.count > 0 && <span>{r.count}</span>}
        </button>
      ))}
      {floats.map((f) => (
        <span key={f.id} className="float-emoji"><LikeIcon /></span>
      ))}
    </div>
  );
}

// ---------------- Scores ----------------

function Scores({ state, send, isHost }: { state: ClientState; send: Send; isHost: boolean }) {
  return (
    <>
      <div className="card">
        <h2>ตารางคะแนน</h2>
        <AnimatedScores state={state} />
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
  return (
    <Podium players={state.players}>
      {!!state.awards?.length && (
        <div className="card">
          <h2>ฉายาประจำเกม</h2>
          <div className="awards">
            {state.awards.map((a) => (
              <div key={a.id} className={`award ${a.winners.some((w) => w.includes(state.you)) ? 'me' : ''}`}>
                <span className="award-emoji">{a.emoji}</span>
                <div className="grow">
                  <div className="award-title">{a.title}</div>
                  <div className="award-names">{awardNames(a, state.players)}</div>
                  <div className="small muted">{a.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="card"><ScoreList state={{ ...state, gained: {} }} /></div>
      <ShareSummary state={state} />
      {isHost ? (
        <button className="pink block" onClick={() => send('advance')}>เล่นอีกรอบ</button>
      ) : (
        <p className="center muted small">รอหัวห้องเริ่มเกมใหม่…</p>
      )}
    </Podium>
  );
}

function ShareSummary({ state }: { state: ClientState }) {
  const [url, setUrl] = useState('');
  const file = useRef<File | null>(null);
  const [canShare, setCanShare] = useState(false);
  // redraw only when what the picture shows changes, not on every broadcast
  const key = JSON.stringify([state.awards, state.players.map((p) => [p.id, p.name, p.score, p.color, p.photo, p.face])]);

  useEffect(() => {
    let stale = false;
    let made = '';
    drawSummary(state)
      .then((blob) => {
        if (stale) return;
        const f = new File([blob], 'jurgun.png', { type: 'image/png' });
        file.current = f;
        // the share sheet needs https; on plain Wi-Fi addresses people save the picture instead
        setCanShare(!!navigator.canShare?.({ files: [f] }));
        made = URL.createObjectURL(blob);
        setUrl(made);
      })
      .catch(() => {});
    return () => {
      stale = true;
      if (made) URL.revokeObjectURL(made);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!url) return null;
  return (
    <div className="card center stack">
      <h2 style={{ margin: 0 }}>ภาพสรุปไว้แชร์</h2>
      <img className="summary-img" src={url} alt="ภาพสรุปผลเกม" />
      {canShare ? (
        <button className="block" onClick={() => file.current && navigator.share({ files: [file.current] }).catch(() => {})}>แชร์ภาพ</button>
      ) : (
        <a className="button-link" href={url} download="jurgun.png">บันทึกภาพ</a>
      )}
      <div className="small muted">บนมือถือ แตะค้างที่ภาพเพื่อบันทึกได้ด้วย</div>
    </div>
  );
}
