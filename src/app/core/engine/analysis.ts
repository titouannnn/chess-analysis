import { decimal, labels } from '../i18n';
import type { Color } from '../models';

/** Évaluation d'une position, toujours du point de vue des Blancs. */
export interface Evaluation {
  cp?: number;
  mate?: number;
  depth: number;
  /** Partie terminée dans cette position : camp vainqueur, ou nulle. */
  over?: Color | 'draw';
  /** Meilleur coup en notation UCI (absent si la partie est finie). */
  best?: string;
  pv?: string[];
}

export type MoveClass = 'book' | 'best' | 'excellent' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';

export interface MoveReport {
  class: MoveClass;
  /** Précision du coup, de 0 à 100. */
  accuracy: number;
  /** Points de chances de gain perdus, de 0 à 100. */
  loss: number;
}

export interface GameAnalysis {
  /** Coups SAN séparés par des espaces. */
  key: string;
  depth: number;
  date: number;
  /** Une évaluation par position, position initiale comprise. */
  evals: Evaluation[];
  reports: MoveReport[];
  accuracy: Record<Color, number>;
}

export const MOVE_CLASSES: Record<MoveClass, { label: string; plural: string; glyph: string }> = {
  book: Object.assign(labels({ label: 'Book', plural: 'Book' }), { glyph: '' }),
  best: Object.assign(labels({ label: 'Best move', plural: 'Best moves' }), { glyph: '' }),
  excellent: Object.assign(labels({ label: 'Excellent', plural: 'Excellent moves' }), { glyph: '' }),
  good: Object.assign(labels({ label: 'Good', plural: 'Good moves' }), { glyph: '' }),
  inaccuracy: Object.assign(labels({ label: 'Inaccuracy', plural: 'Inaccuracies' }), { glyph: '?!' }),
  mistake: Object.assign(labels({ label: 'Mistake', plural: 'Mistakes' }), { glyph: '?' }),
  blunder: Object.assign(labels({ label: 'Blunder', plural: 'Blunders' }), { glyph: '??' }),
};

export type Score = Pick<Evaluation, 'cp' | 'mate' | 'over'>;

/** Chances de gain des Blancs (0–100), modèle statistique publié par Lichess. */
export function winPercent(e: Score): number {
  if (e.over) return e.over === 'white' ? 100 : e.over === 'black' ? 0 : 50;
  if (e.mate !== undefined) return e.mate > 0 ? 100 : 0;
  const cp = Math.max(-1000, Math.min(1000, e.cp ?? 0));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

/** Un coup vaut le meilleur s'il coûte moins de 4 points de chances de gain. */
export const isEquivalent = (before: Evaluation, after: Evaluation, color: Color): boolean => winFor(before, color) - winFor(after, color) < 4;

const winFor = (e: Evaluation, color: Color): number => (color === 'white' ? winPercent(e) : 100 - winPercent(e));

export function moveAccuracy(loss: number): number {
  if (loss <= 0) return 100;
  return Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669 + 1));
}

export function classify(loss: number, isBest: boolean): MoveClass {
  if (isBest) return 'best';
  if (loss < 2) return 'excellent';
  if (loss < 5) return 'good';
  if (loss < 10) return 'inaccuracy';
  if (loss < 15) return 'mistake';
  return 'blunder';
}

const mover = (i: number, first: Color): Color => ((i % 2 === 0) === (first === 'white') ? 'white' : 'black');

/** `ucis[i]` est le coup joué depuis la position `evals[i]` ; `first` a joué le premier. */
export function reportMoves(evals: readonly Evaluation[], ucis: readonly string[], bookPlies: number, first: Color = 'white'): MoveReport[] {
  return ucis.map((uci, i) => {
    const color = mover(i, first);
    const isBest = evals[i].best === uci;
    const loss = isBest ? 0 : Math.max(0, winFor(evals[i], color) - winFor(evals[i + 1], color));
    const cls: MoveClass = i < bookPlies && loss < 10 ? 'book' : classify(loss, isBest);
    return { class: cls, accuracy: moveAccuracy(loss), loss };
  });
}

const mean = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;

function deviation(xs: readonly number[]): number {
  const m = mean(xs);
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)));
}

/**
 * Précision d'un camp, méthode Lichess : moyenne entre une moyenne pondérée par la
 * volatilité de la position et une moyenne harmonique, qui sanctionne les gros écarts.
 */
export function gameAccuracy(evals: readonly Evaluation[], reports: readonly MoveReport[], color: Color, first: Color = 'white'): number {
  const wins = evals.map(winPercent);
  const size = Math.max(2, Math.min(8, Math.floor(reports.length / 10)));
  const picked: { acc: number; weight: number }[] = [];
  reports.forEach((r, i) => {
    if (mover(i, first) !== color) return;
    const start = Math.max(0, Math.min(i + 2 - size, wins.length - size));
    const weight = Math.max(0.5, Math.min(12, deviation(wins.slice(start, start + size))));
    picked.push({ acc: r.accuracy, weight });
  });
  if (picked.length === 0) return 0;
  const weighted = picked.reduce((s, p) => s + p.acc * p.weight, 0) / picked.reduce((s, p) => s + p.weight, 0);
  const harmonic = picked.length / picked.reduce((s, p) => s + 1 / Math.max(1, p.acc), 0);
  return (weighted + harmonic) / 2;
}

export function buildAnalysis(
  sans: readonly string[],
  ucis: readonly string[],
  evals: Evaluation[],
  bookPlies: number,
  depth: number,
  first: Color = 'white',
): GameAnalysis {
  const reports = reportMoves(evals, ucis, bookPlies, first);
  return {
    key: sans.join(' '),
    depth,
    date: Date.now(),
    evals,
    reports,
    accuracy: { white: gameAccuracy(evals, reports, 'white', first), black: gameAccuracy(evals, reports, 'black', first) },
  };
}

/** « +1,3 », « −0,4 », « M5 », « −M2 » */
export function formatEval(e: Score | null | undefined): string {
  if (!e) return '–';
  if (e.over) return e.over === 'white' ? '1-0' : e.over === 'black' ? '0-1' : '½-½';
  if (e.mate !== undefined) return `${e.mate < 0 ? '−' : ''}M${Math.abs(e.mate)}`;
  const v = (e.cp ?? 0) / 100;
  const abs = Math.abs(v).toFixed(1);
  return abs === '0.0' ? decimal(0) : `${v > 0 ? '+' : '−'}${decimal(Math.abs(v))}`;
}

export type Phase = 'opening' | 'middlegame' | 'endgame';
export const PHASE_LABELS: Record<Phase, string> = labels({ opening: 'Opening', middlegame: 'Middlegame', endgame: 'Endgame' });

/** Phase d'après le matériel restant (hors pions et rois), sinon d'après l'avancée de la partie. */
export function phaseOf(fen: string, ply: number): Phase {
  const pieces = fen.split(' ')[0].replace(/[^nbrqNBRQ]/g, '').length;
  if (pieces <= 6) return 'endgame';
  return ply < 20 ? 'opening' : 'middlegame';
}
