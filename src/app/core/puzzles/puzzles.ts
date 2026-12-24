import { labels } from '../i18n';
import type { Color } from '../models';

export interface Puzzle {
  id: string;
  /** Position avant le coup adverse qui lance le puzzle. */
  fen: string;
  /** Coups UCI : le premier est joué par l'adversaire, sauf pour vos propres erreurs. */
  moves: string[];
  rating: number;
  themes: string[];
  /** Clé d'ouverture, voir `openingTag`. */
  opening: string | null;
}

export interface PuzzleFile {
  themes: string[];
  openings: string[];
  rows: [id: string, fen: string, moves: string, rating: number, themes: number[], opening: number][];
}

export interface PuzzleProgress {
  rating: number;
  played: number;
  solved: number;
  streak: number;
  bestStreak: number;
  /** Derniers puzzles vus, pour ne pas les reproposer. */
  seen: string[];
  history: number[];
}

export type Difficulty = 'easy' | 'normal' | 'hard';
export const DIFFICULTY_OFFSET: Record<Difficulty, number> = { easy: -250, normal: 0, hard: 250 };

export const newProgress = (rating: number): PuzzleProgress => ({
  rating: Math.round(Math.max(600, Math.min(2400, rating))),
  played: 0,
  solved: 0,
  streak: 0,
  bestStreak: 0,
  seen: [],
  history: [],
});

const MAX_SEEN = 600;
const MAX_HISTORY = 100;

/** Classement Elo : pas plus grand au début, pour trouver vite le bon niveau. */
export function record(p: PuzzleProgress, puzzle: Pick<Puzzle, 'id' | 'rating'>, success: boolean): PuzzleProgress {
  const expected = 1 / (1 + 10 ** ((puzzle.rating - p.rating) / 400));
  const k = p.played < 20 ? 40 : 20;
  const rating = Math.round(Math.max(400, p.rating + k * ((success ? 1 : 0) - expected)));
  const streak = success ? p.streak + 1 : 0;
  return {
    rating,
    played: p.played + 1,
    solved: p.solved + (success ? 1 : 0),
    streak,
    bestStreak: Math.max(p.bestStreak, streak),
    seen: [...p.seen.filter((id) => id !== puzzle.id), puzzle.id].slice(-MAX_SEEN),
    history: [...p.history, rating].slice(-MAX_HISTORY),
  };
}

export interface PuzzleQuery {
  theme: string | null;
  openings: readonly string[] | null;
  difficulty: Difficulty;
}

export const matches = (p: Puzzle, q: PuzzleQuery): boolean =>
  (!q.theme || p.themes.includes(q.theme)) && (!q.openings || (p.opening !== null && q.openings.includes(p.opening)));

/** Tire un puzzle parmi les plus proches du niveau visé, de préférence jamais vu. */
export function pick(all: readonly Puzzle[], q: PuzzleQuery, progress: PuzzleProgress, random: () => number = Math.random): Puzzle | null {
  const pool = all.filter((p) => matches(p, q));
  if (!pool.length) return null;
  const seen = new Set(progress.seen);
  const fresh = pool.filter((p) => !seen.has(p.id));
  const last = progress.seen.at(-1);
  const candidates = fresh.length ? fresh : pool.length > 1 ? pool.filter((p) => p.id !== last) : pool;
  const target = progress.rating + DIFFICULTY_OFFSET[q.difficulty];
  const close = [...candidates].sort((a, b) => Math.abs(a.rating - target) - Math.abs(b.rating - target)).slice(0, 15);
  return close[Math.floor(random() * close.length)];
}

export function decode(file: PuzzleFile, tag: (name: string) => string): Puzzle[] {
  const openings = file.openings.map(tag);
  return file.rows.map(([id, fen, moves, rating, themes, opening]) => ({
    id,
    fen,
    moves: moves.split(' '),
    rating,
    themes: themes.map((t) => file.themes[t]),
    opening: opening < 0 ? null : openings[opening],
  }));
}

/** Seuls ces thèmes disent quelque chose de la tactique ; les autres décrivent la longueur ou l'origine. */
export const THEME_LABELS: Record<string, string> = labels({
  mateIn1: 'Mate in 1',
  mateIn2: 'Mate in 2',
  mateIn3: 'Mate in 3',
  fork: 'Fork',
  pin: 'Pin',
  skewer: 'Skewer',
  discoveredAttack: 'Discovered attack',
  doubleCheck: 'Double check',
  hangingPiece: 'Hanging piece',
  trappedPiece: 'Trapped piece',
  sacrifice: 'Sacrifice',
  deflection: 'Deflection',
  attraction: 'Attraction',
  intermezzo: 'Intermezzo',
  capturingDefender: 'Capturing the defender',
  clearance: 'Clearance',
  defensiveMove: 'Defensive move',
  quietMove: 'Quiet move',
  kingsideAttack: 'Kingside attack',
  queensideAttack: 'Queenside attack',
  attackingF2F7: 'Attack on f2 or f7',
  exposedKing: 'Exposed king',
  backRankMate: 'Back-rank mate',
  smotheredMate: 'Smothered mate',
  advancedPawn: 'Advanced pawn',
});

export interface Exercise {
  puzzle: Puzzle;
  /** Camp qui résout. */
  color: Color;
}
