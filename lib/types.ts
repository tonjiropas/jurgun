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
  authors: string[];
  voters: string[];
}

export interface Settings {
  decks: string[];
  rounds: number;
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
  deckName?: string;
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
