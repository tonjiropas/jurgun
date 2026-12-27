export type Mode = 'classic' | 'friends';

export type Phase = 'lobby' | 'answer' | 'vote' | 'reveal' | 'scores' | 'final';

export interface PublicPlayer {
  id: string;
  name: string;
  score: number;
  connected: boolean;
  color: string;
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
}

export interface RevealOption {
  id: string;
  text: string;
  isTruth: boolean;
  isBot?: boolean;
  authors: string[];
  voters: string[];
  reactions: { emoji: string; count: number; mine: boolean }[];
}

export interface Settings {
  mode: Mode;
  decks: string[];
  /** classic mode: number of questions */
  rounds: number;
  /** friends mode: how many times each player is the round's host */
  turns: number;
}

/** The personalised view of a room that the server sends to one player. */
export interface ClientState {
  code: string;
  phase: Phase;
  you: string;
  hostId: string;
  players: PublicPlayer[];
  settings: Settings;
  decks: DeckInfo[];
  round: number;
  totalRounds: number;
  prompt?: string;
  /** friends mode: the player whose answer is the truth this round */
  subjectId?: string;
  /** ids of players expected to vote this round */
  voters?: string[];
  /** friends mode: players whose "fake" matched the host's answer exactly */
  matched?: string[];
  deckName?: string;
  /** emoji picture for the question */
  pic?: string;
  /** Milliseconds left in the current timed phase, measured when the state was sent. */
  timeLeft?: number;
  myAnswer?: string;
  options?: VoteOption[];
  myVote?: string;
  reveal?: RevealOption[];
  gained?: Record<string, number>;
}

export interface Ack {
  ok: boolean;
  error?: string;
  code?: string;
}
