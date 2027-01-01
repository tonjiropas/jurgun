/** 'jurgun' is the game called รู้จักเพื่อน on screen. */
export type GameId = 'jurgun' | 'spy' | 'dream' | 'word' | 'tea';

export type Mode = 'classic' | 'friends' | 'tease' | 'icebreak' | 'odd' | 'fun' | 'joke'
  | 'love' | 'blunder' | 'school' | 'money' | 'future' | 'choose' | 'survive' | 'headline' | 'office' | 'party';

/** Special cards. Every player gets one of each per game. */
export type Card = 'cut' | 'bet';

export type Phase = 'lobby' | 'answer' | 'vote' | 'reveal' | 'scores' | 'final';

export interface PublicPlayer {
  id: string;
  name: string;
  score: number;
  connected: boolean;
  color: string;
  /** address of their profile photo, if they added one */
  photo?: string;
  /** or the emoji they picked instead */
  face?: string;
  submitted: boolean;
  voted: boolean;
}

export interface DeckInfo {
  id: string;
  name: string;
  emoji: string;
  description: string;
  count: number;
}

export interface VoteOption {
  id: string;
  text: string;
  mine: boolean;
  /** removed for you by your "cut" card (known to be wrong) */
  cut?: boolean;
}

export interface RevealOption {
  id: string;
  text: string;
  isTruth: boolean;
  isBot?: boolean;
  /** tease mode: the room's favourite (ties share it) */
  top?: boolean;
  authors: string[];
  voters: string[];
  reactions: { emoji: string; count: number; mine: boolean }[];
}

export interface Settings {
  mode: Mode;
  decks: string[];
  /** classic mode: number of questions */
  rounds: number;
  /** friends mode: how many times each player is the round's host; tease mode: how many questions are about them */
  turns: number;
}

/** End-of-game title. Ties share it, so `winners` can hold several players (or pairs). */
export interface Award {
  id: 'knows' | 'liar' | 'fooled' | 'pair' | 'loved' | 'top' | 'fans';
  emoji: string;
  title: string;
  detail: string;
  /** each entry is one player id, or two for the best-friends pair */
  winners: string[][];
}

/** The part of a room's view that every game shares. */
interface CommonState {
  code: string;
  you: string;
  hostId: string;
  players: PublicPlayer[];
  round: number;
  totalRounds: number;
  /** Milliseconds left in the current timed phase, measured when the state was sent. */
  timeLeft?: number;
  /** games with turns: whose turns come after this one, in order, going round until the game ends */
  upNext?: string[];
}

/** The personalised view of a room that the server sends to one player. */
export interface ClientState extends CommonState {
  game: 'jurgun';
  phase: Phase;
  settings: Settings;
  decks: DeckInfo[];
  prompt?: string;
  /** friends mode: the player whose answer is the truth this round */
  subjectId?: string;
  /** voting modes: the player this question is about */
  targetId?: string;
  /** name that goes in the question: the friends-mode host or the player it is about (kept if they leave) */
  targetName?: string;
  /** ids of players expected to vote this round */
  voters?: string[];
  /** friends mode: players whose "fake" matched the host's answer exactly */
  matched?: string[];
  deckName?: string;
  /** emoji picture for the question */
  pic?: string;
  myAnswer?: string;
  options?: VoteOption[];
  myVote?: string;
  reveal?: RevealOption[];
  /** points won this round; negative after a lost bet */
  gained?: Record<string, number>;
  /** which special cards you still hold */
  myCards: Record<Card, boolean>;
  /** vote phase: you have the double-or-lose card on the table */
  myBet?: boolean;
  /** after the reveal: players who bet this round */
  bets?: string[];
  /** final phase only */
  awards?: Award[];
}

export type SpyPhase = 'lobby' | 'talk' | 'vote' | 'result' | 'final';

export interface SpySettings {
  rounds: number;
  /** length of the question time */
  minutes: number;
}

/** What a player's secret card says. */
export type SpySecret = { spy: true } | { spy: false; place: string; job: string };

/**
 * How a round ended: the vote found the spy, the spy got away, the spy named the place (right or
 * wrong), or too many people left.
 */
export type SpyEnd = 'caught' | 'escaped' | 'guessed' | 'missed' | 'gone';

export interface SpyResult {
  end: SpyEnd;
  /** kept as a name too, in case they leave */
  spyId: string;
  spyName: string;
  place: string;
  /** the place the spy named */
  guess?: string;
  /** voter -> the player they accused */
  votes: Record<string, string>;
  /** the player the room voted out, if one had the most votes */
  accused?: string;
}

/** One player's view of a สายลับอยู่ไหน room. It never says who the spy is before the result. */
export interface SpyState extends CommonState {
  game: 'spy';
  phase: SpyPhase;
  settings: SpySettings;
  /** every place it could be, in the same order for everyone */
  places: { name: string; emoji: string }[];
  /** players in this round; people who join halfway wait for the next one */
  playing: string[];
  /** missing if you are not in this round */
  secret?: SpySecret;
  /** the order in which players ask, round and round; whoever's turn it is can question anyone */
  order: string[];
  /** who asked the first question */
  starterId?: string;
  askerId?: string;
  /** counts the turns, so two taps at once move on only one step */
  turn: number;
  /** players who want to vote before the time is up, and how many it takes */
  ready: string[];
  readyNeeded: number;
  myVote?: string;
  result?: SpyResult;
  gained?: Record<string, number>;
}

export type DreamPhase = 'lobby' | 'clue' | 'pick' | 'vote' | 'result' | 'final';

export interface DreamSettings {
  /** how many times each player is the storyteller */
  turns: number;
}

/** A card on the table. Who laid it is only sent with the result. */
export interface DreamCard {
  card: number;
  mine: boolean;
  ownerId?: string;
  /** kept as a name too, in case they leave */
  ownerName?: string;
  voters?: string[];
}

/** One player's view of a ใบ้ฝัน room. */
export interface DreamState extends CommonState {
  game: 'dream';
  phase: DreamPhase;
  settings: DreamSettings;
  playing: string[];
  /** your cards: numbers of the pictures in public/cards */
  hand: number[];
  /** the one you drew to replace the card you played last round */
  newCard?: number;
  tellerId?: string;
  tellerName?: string;
  clue?: string;
  /** what you laid down this round */
  myCard?: number;
  myVote?: number;
  table?: DreamCard[];
  /** the storyteller was away: nobody scored */
  skipped?: boolean;
  gained?: Record<string, number>;
}

export type WordPhase = 'lobby' | 'talk' | 'result' | 'final';

/** which words are used: three levels and four themes */
export type WordLevel = 'easy' | 'medium' | 'hard' | 'store' | 'catchphrase' | 'food' | 'travel';

export interface WordSettings {
  level: WordLevel;
  rounds: number;
  minutes: number;
}

/** Someone said their own word. */
export interface WordCatch {
  id: number;
  targetId: string;
  targetName: string;
  byId: string;
  byName: string;
  word: string;
}

/** One player's view of a คำต้องห้าม room. Their own word is left out until the round ends. */
export interface WordState extends CommonState {
  game: 'word';
  phase: WordPhase;
  settings: WordSettings;
  playing: string[];
  /** player -> their forbidden word */
  words: Record<string, string>;
  /** player -> how to get them to say it; while talking, and never one for your own word */
  hints?: Record<string, string>;
  /** catches waiting for another player to agree; never one about you */
  claims: { id: number; targetId: string; byId: string }[];
  catches: WordCatch[];
  topic?: string;
  /** players who were not caught this round */
  safe?: string[];
  gained?: Record<string, number>;
}

export type TeaPhase = 'lobby' | 'ready' | 'guess' | 'pick' | 'result' | 'final';

/** the categories of ชาเย็น */
export type TeaLevel = 'general' | 'store' | 'food' | 'animals' | 'jobs' | 'travel' | 'hobbies' | 'kids' | 'home' | 'actions' | 'catchphrase' | 'hard';

export interface TeaSettings {
  level: TeaLevel;
  /** how many times each player guesses */
  turns: number;
  seconds: number;
}

export interface TeaWord {
  word: string;
  got: boolean;
}

export interface TeaState extends CommonState {
  game: 'tea';
  phase: TeaPhase;
  settings: TeaSettings;
  guesserId?: string;
  guesserName?: string;
  /** words guessed and skipped so far this turn */
  got: number;
  skipped?: number;
  lastGot?: string;
  /** the word to give clues for, its number and an idea for a clue; never sent to the guesser */
  word?: string;
  wordNo?: number;
  hint?: string;
  /** this turn's words, once it is over */
  words: TeaWord[];
  bestId?: string;
  nextId?: string;
  gained?: Record<string, number>;
}

export type RoomState = ClientState | SpyState | DreamState | WordState | TeaState;

export interface Ack {
  ok: boolean;
  error?: string;
  code?: string;
}
