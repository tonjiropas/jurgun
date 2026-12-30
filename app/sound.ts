'use client';

/**
 * Tiny Web Audio synth for Jurgun's sound effects. Everything is generated in
 * the browser, so there are no audio files. Phones only allow sound after a
 * tap, so the context is unlocked on the first pointerdown.
 */
const KEY = 'jurgun.muted';
let ctx: AudioContext | null = null;
let muted = false;

if (typeof window !== 'undefined') {
  muted = localStorage.getItem(KEY) === '1';
  const unlock = () => {
    getCtx()?.resume();
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock);
}

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  return ctx;
}

export function isMuted() {
  return muted;
}

export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem(KEY, m ? '1' : '0');
}

interface Note {
  freq: number;
  at?: number; // seconds from now
  dur?: number;
  type?: OscillatorType;
  gain?: number;
  slideTo?: number;
}

function play(notes: Note[]) {
  if (muted) return;
  const c = getCtx();
  if (!c || c.state !== 'running') return;
  const now = c.currentTime;
  for (const n of notes) {
    const t = now + (n.at ?? 0);
    const dur = n.dur ?? 0.15;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = n.type ?? 'sine';
    osc.frequency.setValueAtTime(n.freq, t);
    if (n.slideTo) osc.frequency.exponentialRampToValueAtTime(n.slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(n.gain ?? 0.18, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(c.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }
}

export const sfx = {
  /** countdown tick; `urgent` for the last 3 seconds */
  tick(urgent: boolean) {
    play(urgent ? [{ freq: 1320, dur: 0.09, type: 'square', gain: 0.09 }] : [{ freq: 880, dur: 0.05, type: 'triangle', gain: 0.12 }]);
  },
  /** time's up buzzer */
  timeUp() {
    play([{ freq: 220, dur: 0.35, type: 'sawtooth', gain: 0.1, slideTo: 150 }]);
  },
  /** a fake answer slides in during the reveal */
  revealFake() {
    play([
      { freq: 520, dur: 0.12, type: 'triangle', slideTo: 340 },
      { freq: 260, at: 0.08, dur: 0.12, type: 'sine', gain: 0.12 },
    ]);
  },
  /** the real answer: little fanfare */
  revealTruth() {
    play([
      { freq: 523.25, dur: 0.14, type: 'triangle' },
      { freq: 659.25, at: 0.12, dur: 0.14, type: 'triangle' },
      { freq: 783.99, at: 0.24, dur: 0.14, type: 'triangle' },
      { freq: 1046.5, at: 0.36, dur: 0.4, type: 'triangle', gain: 0.22 },
    ]);
  },
  /** you found the truth / you were the round host */
  win() {
    play([
      { freq: 784, dur: 0.1, type: 'square', gain: 0.08 },
      { freq: 1046.5, at: 0.1, dur: 0.1, type: 'square', gain: 0.08 },
      { freq: 1318.5, at: 0.2, dur: 0.3, type: 'square', gain: 0.08 },
    ]);
  },
  /** you got fooled: sad trombone */
  lose() {
    play([
      { freq: 392, dur: 0.25, type: 'sawtooth', gain: 0.07 },
      { freq: 370, at: 0.25, dur: 0.25, type: 'sawtooth', gain: 0.07 },
      { freq: 349, at: 0.5, dur: 0.25, type: 'sawtooth', gain: 0.07 },
      { freq: 330, at: 0.75, dur: 0.6, type: 'sawtooth', gain: 0.07, slideTo: 300 },
    ]);
  },
  /** the round's host is introduced */
  host() {
    play([
      { freq: 587, dur: 0.12, type: 'triangle' },
      { freq: 880, at: 0.12, dur: 0.3, type: 'triangle', gain: 0.2 },
    ]);
  },
  /** scissors: two snips */
  cut() {
    play([
      { freq: 2400, dur: 0.05, type: 'square', gain: 0.06, slideTo: 1200 },
      { freq: 2600, at: 0.14, dur: 0.05, type: 'square', gain: 0.06, slideTo: 1200 },
      { freq: 420, at: 0.4, dur: 0.35, type: 'sine', gain: 0.14, slideTo: 110 },
    ]);
  },
  /** dice rolling on a table */
  dice() {
    play([0, 0.1, 0.19, 0.3, 0.45].map((at, i) => ({ freq: 300 + (i % 2) * 90, at, dur: 0.05, type: 'square' as const, gain: 0.09 })));
  },
  /** podium place shown: 0 first, then higher */
  place(n: number) {
    play([{ freq: 330 + n * 110, dur: 0.25, type: 'triangle', gain: 0.2 }]);
  },
  /** scoreboard counting; the pitch climbs with `t` from 0 to 1 */
  count(t: number) {
    play([{ freq: 500 + 500 * t, dur: 0.05, type: 'triangle', gain: 0.08 }]);
  },
  /** scoreboard rows change places */
  slide() {
    play([{ freq: 330, dur: 0.35, type: 'triangle', gain: 0.14, slideTo: 880 }]);
  },
  /** emoji reaction pop */
  pop() {
    play([{ freq: 600, dur: 0.08, type: 'sine', gain: 0.15, slideTo: 1200 }]);
  },
};
