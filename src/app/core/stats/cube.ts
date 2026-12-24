import { hour, labels, month, t, weekday } from '../i18n';
import { familyName, openingFamily, openingName } from '../chess/openings';
import { Game, TERMINATION_LABELS, TIME_CLASSES, TIME_CLASS_LABELS } from '../models';
import { Castling, SessionFact, castling, clockShare, sansOf } from './facts';
import { overPerformance, scoreOf, tally } from './stats';
import { performanceRating } from './verdict';

/*
 * Le Labo : n'importe quelle mesure, croisée avec n'importe quel critère.
 */

export interface CubeContext {
  sessions: ReadonlyMap<string, SessionFact>;
}

export interface Slot {
  key: string;
  label: string;
  /** Ordre naturel (heures, mois…). Absent : on classe par valeur. */
  order?: number;
}

export interface Dimension {
  key: string;
  /** À traduire à l'affichage, comme `group` et `help`. */
  label: string;
  group: 'Opening' | 'Time' | 'Opponent' | 'Course of play';
  slot: (g: Game, ctx: CubeContext) => Slot | null;
}

const CASTLING = labels({ short: 'Short castling', long: 'Long castling', none: 'No castling' });

const AFTER = labels({ win: 'After a win', draw: 'After a draw', loss: 'After a loss' });

const band = (value: number, size: number, format: (from: number) => string): Slot => {
  const from = Math.floor(value / size) * size;
  return { key: String(from), label: format(from), order: from };
};
const steps = (value: number, list: readonly [max: number, label: string][]): Slot => {
  const i = list.findIndex(([max]) => value <= max);
  return { key: String(i), label: list[i][1], order: i };
};
const side = (c: Castling): Slot => ({ key: c, label: CASTLING[c] });
const text = (label: string): Slot => ({ key: label, label });

export const DIMENSIONS: readonly Dimension[] = [
  { key: 'opening', label: 'Opening', group: 'Opening', slot: (g) => ({ key: openingFamily(g.opening), label: familyName(g.opening) }) },
  { key: 'variation', label: 'Variation', group: 'Opening', slot: (g) => ({ key: g.opening, label: openingName(g.opening) }) },
  { key: 'color', label: 'Color', group: 'Opening', slot: (g) => ({ key: g.color, label: g.color === 'white' ? t('White') : t('Black') }) },
  { key: 'first', label: 'White\'s first move', group: 'Opening', slot: (g) => text(`1. ${sansOf(g)[0]}`) },
  {
    key: 'book',
    label: 'Moves in book',
    group: 'Opening',
    slot: (g) => steps(g.bookPlies / 2, [[1, t('1 move at most')], [2, t('2 moves')], [3, t('3 moves')], [4, t('4 moves')], [6, t('5 to 6 moves')], [99, t('7 moves or more')]]),
  },
  { key: 'timecontrol', label: 'Time control', group: 'Time', slot: (g) => ({ key: g.timeClass, label: TIME_CLASS_LABELS[g.timeClass], order: TIME_CLASSES.indexOf(g.timeClass) }) },
  { key: 'year', label: 'Year', group: 'Time', slot: (g) => band(new Date(g.date).getFullYear(), 1, String) },
  {
    key: 'month',
    label: 'Month',
    group: 'Time',
    slot: (g) => {
      const d = new Date(g.date);
      const k = d.getFullYear() * 12 + d.getMonth();
      return { key: String(k), label: `${month(d.getMonth())} ${d.getFullYear()}`, order: k };
    },
  },
  { key: 'weekday', label: 'Day of the week', group: 'Time', slot: (g) => {
      const day = (new Date(g.date).getDay() + 6) % 7;
      return { key: String(day), label: weekday(day), order: day };
    } },
  { key: 'hour', label: 'Time of day', group: 'Time', slot: (g) => band(new Date(g.date).getHours(), 1, hour) },
  {
    key: 'session',
    label: 'Game of the session',
    group: 'Time',
    slot: (g, c) => steps(c.sessions.get(g.id)?.rank ?? 1, [[1, t('1st game')], [2, t('2nd game')], [3, t('3rd game')], [5, t('4th and 5th')], [8, t('6th to 8th')], [1e9, t('9th and later')]]),
  },
  {
    key: 'previous',
    label: 'Previous result',
    group: 'Time',
    slot: (g, c) => {
      const p = c.sessions.get(g.id)?.previous ?? null;
      return p === null ? { key: 'start', label: t('Start of a session'), order: 0 } : { key: p, label: AFTER[p], order: 1 };
    },
  },
  {
    key: 'gap',
    label: 'Rating gap',
    group: 'Opponent',
    slot: (g) =>
      g.gap === undefined
        ? null
        : steps(g.gap, [[-100, t('Much weaker (−100)')], [-25, t('Weaker')], [24, t('Same level (±24)')], [99, t('Stronger')], [1e9, t('Much stronger (+100)')]]),
  },
  { key: 'level', label: 'Opponent\'s rating', group: 'Opponent', slot: (g) => (g.opponentRating ? band(g.opponentRating, 100, (f) => t('{from} to {to}', { from: f, to: f + 99 })) : null) },
  { key: 'ending', label: 'How it ended', group: 'Course of play', slot: (g) => ({ key: g.termination, label: TERMINATION_LABELS[g.termination] }) },
  {
    key: 'length',
    label: 'Game length',
    group: 'Course of play',
    slot: (g) => steps(Math.ceil(sansOf(g).length / 2), [[15, t('15 moves at most')], [25, t('16 to 25 moves')], [35, t('26 to 35 moves')], [50, t('36 to 50 moves')], [1e9, t('Over 50 moves')]]),
  },
  { key: 'castling', label: 'Your castling', group: 'Course of play', slot: (g) => side(castling(g, g.color)) },
  { key: 'oppcastling', label: 'Opponent\'s castling', group: 'Course of play', slot: (g) => side(castling(g, g.color === 'white' ? 'black' : 'white')) },
];

export interface Measure {
  key: string;
  label: string;
  /** « percent » : 0 à 100 ; « signed » : écart ; « number » : nombre libre. */
  format: 'percent' | 'signed' | 'number' | 'decimal';
  /** Point zéro des barres. */
  help: string;
  of: (games: readonly Game[]) => number | null;
}

const share = (games: readonly Game[], test: (g: Game) => boolean): number => (games.filter(test).length / games.length) * 100;
const average = (values: readonly (number | null | undefined)[]): number | null => {
  const known = values.filter((v): v is number => v != null);
  return known.length ? known.reduce((a, b) => a + b, 0) / known.length : null;
};

export const MEASURES: readonly Measure[] = [
  { key: 'points', label: 'Points scored', format: 'percent', help: 'A win counts 1, a draw ½.', of: (g) => scoreOf(tally(g)) },
  {
    key: 'gap',
    label: 'Score vs expected',
    format: 'signed',
    help: 'Points scored, minus what the rating gap predicts.',
    of: (g) => {
      const p = overPerformance(g);
      return p.n ? p.delta : null;
    },
  },
  { key: 'games', label: 'Number of games', format: 'number', help: 'Games played.', of: (g) => g.length },
  { key: 'performance', label: 'Elo performance', format: 'number', help: 'The rating your results are worth.', of: performanceRating },
  { key: 'wins', label: 'Win rate', format: 'percent', help: 'Draws not included.', of: (g) => share(g, (x) => x.outcome === 'win') },
  { key: 'draws', label: 'Draw rate', format: 'percent', help: 'Drawn games.', of: (g) => share(g, (x) => x.outcome === 'draw') },
  { key: 'losses', label: 'Loss rate', format: 'percent', help: 'Lost games.', of: (g) => share(g, (x) => x.outcome === 'loss') },
  { key: 'mates', label: 'Wins by checkmate', format: 'percent', help: 'Out of all games.', of: (g) => share(g, (x) => x.outcome === 'win' && x.termination === 'checkmate') },
  { key: 'flags', label: 'Losses on time', format: 'percent', help: 'Out of all games.', of: (g) => share(g, (x) => x.outcome === 'loss' && x.termination === 'timeout') },
  { key: 'clock', label: 'Time left at move 20', format: 'percent', help: 'Share of your starting time.', of: (g) => average(g.map((x) => clockShare(x, x.color, 20))) },
  { key: 'length', label: 'Average length', format: 'decimal', help: 'In moves.', of: (g) => average(g.map((x) => Math.ceil(sansOf(x).length / 2))) },
  { key: 'book', label: 'Moves in the book', format: 'decimal', help: 'Moves played before leaving named opening positions.', of: (g) => average(g.map((x) => x.bookPlies / 2)) },
  { key: 'accuracy', label: 'Accuracy', format: 'percent', help: 'As given by the platform, when available.', of: (g) => average(g.map((x) => x.accuracy)) },
  { key: 'opponent', label: 'Average opponent rating', format: 'number', help: 'Average Elo rating.', of: (g) => average(g.map((x) => x.opponentRating || null)) },
];

export interface CubeCell {
  slot: Slot;
  value: number | null;
  games: Game[];
}

export interface CubeRow extends CubeCell {
  cells: CubeCell[];
}

function split(games: readonly Game[], dim: Dimension, ctx: CubeContext): Map<string, { slot: Slot; games: Game[] }> {
  const map = new Map<string, { slot: Slot; games: Game[] }>();
  for (const g of games) {
    const slot = dim.slot(g, ctx);
    if (!slot) continue;
    const entry = map.get(slot.key);
    if (entry) entry.games.push(g);
    else map.set(slot.key, { slot, games: [g] });
  }
  return map;
}

/** Croise une mesure avec un ou deux critères. Les groupes de moins de `min` parties sont écartés. */
export function crosstab(
  games: readonly Game[],
  measure: Measure,
  by: Dimension,
  then: Dimension | null,
  min: number,
  ctx: CubeContext,
): { rows: CubeRow[]; columns: Slot[]; hidden: number } {
  const groups = [...split(games, by, ctx).values()];
  const kept = groups.filter((g) => g.games.length >= min);
  const ordered = (a: Slot, b: Slot) => a.order! - b.order!;
  const columns = then ? [...split(games, then, ctx).values()].sort((a, b) => (a.slot.order !== undefined ? ordered(a.slot, b.slot) : b.games.length - a.games.length)).map((c) => c.slot).slice(0, 6) : [];
  const rows = kept.map(({ slot, games: list }): CubeRow => {
    const inner = then ? split(list, then, ctx) : null;
    return {
      slot,
      games: list,
      value: measure.of(list),
      cells: columns.map((c) => {
        const found = inner?.get(c.key)?.games ?? [];
        return { slot: c, games: found, value: found.length >= Math.min(min, 3) ? measure.of(found) : null };
      }),
    };
  });
  rows.sort((a, b) => (a.slot.order !== undefined && b.slot.order !== undefined ? ordered(a.slot, b.slot) : (b.value ?? -Infinity) - (a.value ?? -Infinity)));
  return { rows, columns, hidden: groups.length - kept.length };
}
