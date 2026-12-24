import { extractMainline } from '../chess/pgn';
import type { OpeningClassifier } from '../chess/openings';
import type { Game, Outcome, Termination, TimeClass } from '../models';

/* ---------- Chess.com ---------- */

export interface ChesscomPlayer {
  username: string;
  rating: number;
  result: string;
}

export interface ChesscomGame {
  url: string;
  uuid?: string;
  pgn?: string;
  time_control: string;
  time_class: string;
  end_time: number;
  rated: boolean;
  rules: string;
  initial_setup?: string;
  accuracies?: { white: number; black: number };
  white: ChesscomPlayer;
  black: ChesscomPlayer;
}

const CHESSCOM_TERMINATION: Record<string, Termination> = {
  checkmated: 'checkmate',
  resigned: 'resignation',
  timeout: 'timeout',
  abandoned: 'abandoned',
  stalemate: 'stalemate',
  repetition: 'repetition',
  insufficient: 'insufficient',
  timevsinsufficient: 'insufficient',
  agreed: 'agreement',
  '50move': 'fifty',
};

const START_BOARD = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';

export function fromChesscom(
  raw: ChesscomGame,
  username: string,
  profile: string,
  openings: OpeningClassifier,
): Game | null {
  if (raw.rules !== 'chess' || !raw.pgn) return null;
  if (raw.initial_setup && !raw.initial_setup.startsWith(START_BOARD)) return null;
  const me = username.toLowerCase();
  const color = raw.white.username.toLowerCase() === me ? 'white' : raw.black.username.toLowerCase() === me ? 'black' : null;
  if (!color) return null;
  const { moves, clocks } = extractMainline(raw.pgn);
  if (moves.length === 0) return null;

  const mine = raw[color];
  const other = color === 'white' ? raw.black : raw.white;
  const outcome: Outcome = mine.result === 'win' ? 'win' : other.result === 'win' ? 'loss' : 'draw';
  // Le code de fin est porté par le perdant ; en cas de nulle, par les deux joueurs.
  const reason = outcome === 'win' ? other.result : mine.result;
  const book = openings.classify(moves);
  const game: Game = {
    id: `cc:${raw.uuid ?? raw.url.split('/').pop()}`,
    profile,
    platform: 'chess.com',
    url: raw.url,
    date: raw.end_time * 1000,
    timeClass: raw.time_class as TimeClass,
    timeControl: raw.time_control,
    rated: raw.rated,
    color,
    outcome,
    termination: CHESSCOM_TERMINATION[reason] ?? 'other',
    rating: mine.rating,
    opponent: other.username,
    opponentRating: other.rating,
    moves: moves.join(' '),
    eco: book.eco,
    opening: book.name,
    bookPlies: book.plies,
  };
  if (clocks.length === moves.length) game.clocks = clocks;
  if (raw.accuracies) {
    game.accuracy = raw.accuracies[color];
    game.opponentAccuracy = raw.accuracies[color === 'white' ? 'black' : 'white'];
  }
  return game;
}

/* ---------- Lichess ---------- */

interface LichessPlayer {
  user?: { name: string; id: string };
  rating?: number;
  ratingDiff?: number;
  aiLevel?: number;
  analysis?: { accuracy?: number };
}

export interface LichessGame {
  id: string;
  rated: boolean;
  variant: string;
  speed: string;
  createdAt: number;
  lastMoveAt: number;
  status: string;
  winner?: 'white' | 'black';
  players: { white: LichessPlayer; black: LichessPlayer };
  moves?: string;
  clocks?: number[];
  clock?: { initial: number; increment: number };
  daysPerTurn?: number;
}

const LICHESS_TERMINATION: Record<string, Termination> = {
  mate: 'checkmate',
  resign: 'resignation',
  outoftime: 'timeout',
  timeout: 'abandoned',
  noStart: 'abandoned',
  stalemate: 'stalemate',
  insufficientMaterialClaim: 'insufficient',
};

const LICHESS_SPEED: Record<string, TimeClass> = {
  ultraBullet: 'bullet',
  bullet: 'bullet',
  blitz: 'blitz',
  rapid: 'rapid',
  classical: 'classical',
  correspondence: 'daily',
};

export function fromLichess(
  raw: LichessGame,
  username: string,
  profile: string,
  openings: OpeningClassifier,
): Game | null {
  if (raw.variant !== 'standard' || !raw.moves || raw.status === 'aborted') return null;
  const me = username.toLowerCase();
  const color = raw.players.white.user?.id === me ? 'white' : raw.players.black.user?.id === me ? 'black' : null;
  if (!color) return null;
  const mine = raw.players[color];
  const other = raw.players[color === 'white' ? 'black' : 'white'];
  const moves = raw.moves.split(' ');
  const book = openings.classify(moves);
  const outcome: Outcome = !raw.winner ? 'draw' : raw.winner === color ? 'win' : 'loss';
  const game: Game = {
    id: `li:${raw.id}`,
    profile,
    platform: 'lichess',
    url: `https://lichess.org/${raw.id}`,
    date: raw.lastMoveAt || raw.createdAt,
    timeClass: LICHESS_SPEED[raw.speed] ?? 'rapid',
    timeControl: raw.clock ? `${raw.clock.initial}+${raw.clock.increment}` : raw.daysPerTurn ? `1/${raw.daysPerTurn * 86400}` : '',
    rated: raw.rated,
    color,
    outcome,
    termination: lichessTermination(raw),
    // Lichess donne le classement d'avant la partie.
    rating: (mine.rating ?? 0) + (mine.ratingDiff ?? 0),
    opponent: other.user?.name ?? (other.aiLevel ? `Stockfish level ${other.aiLevel}` : 'Anonymous'),
    opponentRating: other.rating ?? 0,
    moves: raw.moves,
    eco: book.eco,
    opening: book.name,
    bookPlies: book.plies,
  };
  if (mine.rating && other.rating) game.gap = other.rating - mine.rating;
  // Lichess envoie parfois une valeur de plus que de coups, et compte en centièmes de seconde.
  if (raw.clocks && raw.clocks.length >= moves.length) {
    game.clocks = raw.clocks.slice(0, moves.length).map((c) => Math.round(c / 10) / 10);
  }
  if (mine.analysis?.accuracy != null) game.accuracy = mine.analysis.accuracy;
  if (other.analysis?.accuracy != null) game.opponentAccuracy = other.analysis.accuracy;
  return game;
}

function lichessTermination(raw: LichessGame): Termination {
  // Temps écoulé sans vainqueur : l'adversaire n'avait plus de quoi mater.
  if (!raw.winner && (raw.status === 'outoftime' || raw.status === 'timeout')) return 'insufficient';
  // « draw » couvre accord, répétition et 50 coups sans les distinguer.
  if (raw.status === 'draw') return 'agreement';
  return LICHESS_TERMINATION[raw.status] ?? 'other';
}
