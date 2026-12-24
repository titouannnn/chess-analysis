import { labels } from './i18n';

export type Color = 'white' | 'black';
export type Platform = 'chess.com' | 'lichess';
export type TimeClass = 'bullet' | 'blitz' | 'rapid' | 'classical' | 'daily';
export type Outcome = 'win' | 'draw' | 'loss';
export type Termination =
  | 'checkmate'
  | 'resignation'
  | 'timeout'
  | 'abandoned'
  | 'stalemate'
  | 'repetition'
  | 'insufficient'
  | 'agreement'
  | 'fifty'
  | 'other';

/** Une partie standard, vue du côté du joueur importé, quelle que soit la plateforme. */
export interface Game {
  id: string;
  profile: string;
  platform: Platform;
  url: string;
  /** Fin de partie, en millisecondes. */
  date: number;
  timeClass: TimeClass;
  timeControl: string;
  rated: boolean;
  color: Color;
  outcome: Outcome;
  termination: Termination;
  /** Classement après la partie. */
  rating: number;
  opponent: string;
  opponentRating: number;
  /** Écart de classement avant la partie (adversaire − joueur), s'il est connu. */
  gap?: number;
  /** Précision fournie par la plateforme, quand elle existe. */
  accuracy?: number;
  opponentAccuracy?: number;
  /** Coups en notation SAN séparés par des espaces. */
  moves: string;
  /** Temps restant après chaque demi-coup, en secondes. */
  clocks?: number[];
  eco: string;
  /** Nom anglais complet, ex. « Sicilian Defense: Alapin Variation ». */
  opening: string;
  /** Nombre de demi-coups de théorie reconnus. */
  bookPlies: number;
}

export interface Profile {
  key: string;
  platform: Platform;
  username: string;
  avatar?: string;
  lastSync: number;
  gameCount: number;
  /** Chess.com : mois terminés déjà importés. */
  doneArchives: string[];
  /** Lichess : date de création de la partie la plus récente importée. */
  newest?: number;
}

export const TIME_CLASSES: readonly TimeClass[] = ['bullet', 'blitz', 'rapid', 'classical', 'daily'];

export const TIME_CLASS_LABELS: Record<TimeClass, string> = labels({
  bullet: 'Bullet',
  blitz: 'Blitz',
  rapid: 'Rapid',
  classical: 'Classical',
  daily: 'Daily',
});

export const TERMINATION_LABELS: Record<Termination, string> = labels({
  checkmate: 'Checkmate',
  resignation: 'Resignation',
  timeout: 'Time out',
  abandoned: 'Abandoned',
  stalemate: 'Stalemate',
  repetition: 'Repetition',
  insufficient: 'Insufficient material',
  agreement: 'Agreement',
  fifty: '50-move rule',
  other: 'Other',
});

export const OUTCOME_LABELS: Record<Outcome, string> = labels({ win: 'Win', draw: 'Draw', loss: 'Loss' });

export const profileKey = (platform: Platform, username: string): string =>
  `${platform}:${username.trim().toLowerCase()}`;

export const opposite = (c: Color): Color => (c === 'white' ? 'black' : 'white');
