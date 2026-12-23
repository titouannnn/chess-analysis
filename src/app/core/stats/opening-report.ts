import { positionKey } from '../chess/openings';
import { INITIAL_FEN, playSans } from '../chess/position';
import { GameAnalysis, winPercent } from '../engine/analysis';
import { Color, Game, Outcome, opposite } from '../models';
import { clockShare, sansOf } from './facts';
import { Tally, expectedScore, tally } from './stats';
import { Summary, performanceRating, summarize } from './verdict';

const POINTS: Record<Outcome, number> = { win: 1, draw: 0.5, loss: 0 };

/* ---------- Arbre du répertoire ---------- */

export interface TreeCell extends Summary {
  san: string;
  /** Coups depuis la position initiale, celui-ci compris. */
  line: string[];
  /** Place dans la colonne, en fraction de la hauteur. */
  from: number;
  size: number;
  depth: number;
}

/**
 * Suites jouées depuis `line`, rangées en colonnes : la hauteur d'une case est la part des parties.
 * Les suites plus petites que `minShare` sont laissées en blanc.
 */
export function repertoire(games: readonly Game[], line: readonly string[], depth: number, minShare = 0.012): TreeCell[] {
  const start = games.filter((g) => {
    const sans = sansOf(g);
    return line.every((san, i) => sans[i] === san);
  });
  const out: TreeCell[] = [];
  if (!start.length) return out;
  const visit = (list: readonly Game[], at: readonly string[], from: number, level: number) => {
    if (level >= depth) return;
    const next = new Map<string, Game[]>();
    for (const g of list) {
      const san = sansOf(g)[at.length];
      if (san === undefined) continue;
      const group = next.get(san);
      if (group) group.push(g);
      else next.set(san, [g]);
    }
    let y = from;
    for (const [san, group] of [...next].sort((a, b) => b[1].length - a[1].length)) {
      const size = group.length / start.length;
      if (size < minShare) break;
      const path = [...at, san];
      out.push({ san, line: path, from: y, size, depth: level, ...summarize(group) });
      visit(group, path, y, level + 1);
      y += size;
    }
  };
  visit(start, line, 0, 0);
  return out;
}

/* ---------- Fiche d'ouverture ---------- */

export interface OpeningOverview extends Summary {
  tally: Tally;
  performance: number | null;
  /** Votre classement moyen au moment de ces parties. */
  ownRating: number | null;
  averageMoves: number;
  bookMoves: number;
  bestWin: Game | null;
  worstLoss: Game | null;
  bySide: { color: Color; summary: Summary; tally: Tally }[];
  first: number;
  last: number;
}

export function overview(games: readonly Game[]): OpeningOverview {
  // L'écart de niveau, et non le classement brut : battre un 700 quand on est 500 vaut plus qu'un 1100 quand on est 1200.
  const rated = games.filter((g) => g.opponentRating && g.gap !== undefined);
  const wins = rated.filter((g) => g.outcome === 'win');
  const losses = rated.filter((g) => g.outcome === 'loss');
  const pick = (list: Game[], better: (a: Game, b: Game) => boolean) => list.reduce<Game | null>((best, g) => (!best || better(g, best) ? g : best), null);
  return {
    ...summarize(games),
    tally: tally(games),
    performance: performanceRating(games),
    ownRating: rated.length ? Math.round(rated.reduce((s, g) => s + g.opponentRating - g.gap!, 0) / rated.length) : null,
    averageMoves: games.reduce((s, g) => s + Math.ceil(sansOf(g).length / 2), 0) / games.length,
    bookMoves: games.reduce((s, g) => s + g.bookPlies / 2, 0) / games.length,
    bestWin: pick(wins, (a, b) => a.gap! > b.gap!),
    worstLoss: pick(losses, (a, b) => a.gap! < b.gap!),
    bySide: (['white', 'black'] as const)
      .map((color) => ({ color, list: games.filter((g) => g.color === color) }))
      .filter((s) => s.list.length)
      .map(({ color, list }) => ({ color, summary: summarize(list), tally: tally(list) })),
    first: Math.min(...games.map((g) => g.date)),
    last: Math.max(...games.map((g) => g.date)),
  };
}

/** Points gagnés ou perdus face au score attendu, cumulés partie après partie. */
export function balance(games: readonly Game[]): { date: number; value: number }[] {
  let sum = 0;
  return [...games]
    .sort((a, b) => a.date - b.date)
    .filter((g) => g.gap !== undefined)
    .map((g) => ({ date: g.date, value: Math.round((sum += POINTS[g.outcome] - expectedScore(g.gap!)) * 100) / 100 }));
}

export interface PeriodRow extends Summary {
  label: string;
}

/** Bilan par trimestre joué, du plus récent au plus ancien. */
export function quarters(games: readonly Game[]): PeriodRow[] {
  const map = new Map<number, Game[]>();
  for (const g of games) {
    const d = new Date(g.date);
    const k = d.getFullYear() * 4 + Math.floor(d.getMonth() / 3);
    const list = map.get(k);
    if (list) list.push(g);
    else map.set(k, [g]);
  }
  const names = ['janv. – mars', 'avr. – juin', 'juil. – sept.', 'oct. – déc.'];
  return [...map].sort((a, b) => b[0] - a[0]).map(([k, list]) => ({ label: `${names[k % 4]} ${Math.floor(k / 4)}`, ...summarize(list) }));
}

export const CLOCK_MOVES = [5, 10, 15, 20, 25, 30, 40];

/** Temps restant moyen, vous et l'adversaire, aux mêmes coups. */
export function clockProfile(games: readonly Game[]): { move: number; mine: number; theirs: number; n: number }[] {
  return CLOCK_MOVES.map((move) => {
    let mine = 0;
    let theirs = 0;
    let n = 0;
    for (const g of games) {
      const a = clockShare(g, g.color, move);
      const b = clockShare(g, opposite(g.color), move);
      if (a === null || b === null) continue;
      mine += a;
      theirs += b;
      n++;
    }
    return { move, mine: n ? mine / n : 0, theirs: n ? theirs / n : 0, n };
  }).filter((r) => r.n >= 3);
}

export interface Deviation extends Summary {
  san: string;
  line: string[];
  /** C'est vous qui quittez le livre. */
  mine: boolean;
}

/** Premiers coups joués après la dernière position répertoriée, du plus fréquent au plus rare. */
export function deviations(games: readonly Game[], max = 8): { mineShare: number; list: Deviation[] } {
  const groups = new Map<string, Game[]>();
  let mine = 0;
  let total = 0;
  for (const g of games) {
    const sans = sansOf(g);
    if (g.bookPlies === 0 || g.bookPlies >= sans.length) continue;
    total++;
    if ((g.bookPlies % 2 === 0) === (g.color === 'white')) mine++;
    const key = `${g.color}|${sans.slice(0, g.bookPlies + 1).join(' ')}`;
    const list = groups.get(key);
    if (list) list.push(g);
    else groups.set(key, [g]);
  }
  const list = [...groups]
    .filter(([, l]) => l.length >= 2)
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, max)
    .map(([key, l]): Deviation => {
      const line = key.split('|')[1].split(' ');
      return { san: line[line.length - 1], line, mine: ((line.length - 1) % 2 === 0) === (l[0].color === 'white'), ...summarize(l) };
    });
  return { mineShare: total ? (mine / total) * 100 : 0, list };
}

/* ---------- D'après Stockfish ---------- */

export interface RecurrentMistake {
  fen: string;
  /** Coups menant à la position. */
  line: string[];
  san: string;
  best: string;
  /** Chances de gain perdues en moyenne, en points. */
  loss: number;
  games: Game[];
}

export interface EngineReport {
  games: number;
  /** Chances de gain du joueur après dix coups, sur 100. */
  afterTen: number | null;
  /** Précision moyenne sur les douze premiers coups. */
  accuracy: number | null;
  mistakes: RecurrentMistake[];
}

export function engineReport(games: readonly Game[], analyses: ReadonlyMap<string, GameAnalysis>): EngineReport {
  const groups = new Map<string, RecurrentMistake & { total: number }>();
  let count = 0;
  let after = 0;
  let afterN = 0;
  let acc = 0;
  let accN = 0;
  for (const g of games) {
    const a = analyses.get(g.moves);
    if (!a) continue;
    count++;
    const at = a.evals[20];
    if (at) {
      const w = winPercent(at);
      after += g.color === 'white' ? w : 100 - w;
      afterN++;
    }
    const sans = sansOf(g);
    const limit = Math.min(24, a.reports.length);
    const bad: number[] = [];
    for (let i = g.color === 'white' ? 0 : 1; i < limit; i += 2) {
      acc += a.reports[i].accuracy;
      accN++;
      if (a.reports[i].loss >= 5 && a.evals[i].best) bad.push(i);
    }
    if (!bad.length) continue;
    const played = playSans(sans.slice(0, limit));
    for (const i of bad) {
      const fen = i ? played[i - 1].fen : INITIAL_FEN;
      const key = `${positionKey(fen)}|${sans[i]}`;
      const known = groups.get(key);
      if (known) {
        known.games.push(g);
        known.total += a.reports[i].loss;
      } else groups.set(key, { fen, line: sans.slice(0, i), san: sans[i], best: a.evals[i].best!, loss: 0, total: a.reports[i].loss, games: [g] });
    }
  }
  return {
    games: count,
    afterTen: afterN ? after / afterN : null,
    accuracy: accN ? acc / accN : null,
    mistakes: [...groups.values()]
      .map(({ total, ...m }) => ({ ...m, loss: total / m.games.length }))
      .sort((a, b) => b.games.length - a.games.length || b.loss - a.loss)
      .slice(0, 6),
  };
}

