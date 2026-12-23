import { familyFr, openingFamily, openingFr } from '../chess/openings';
import { Game, TERMINATION_LABELS, TIME_CLASSES, TIME_CLASS_LABELS } from '../models';
import { SessionFact, castling, clockShare, sansOf } from './facts';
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
  /** Se lit après « par ». */
  label: string;
  group: 'Ouverture' | 'Moment' | 'Adversaire' | 'Déroulement';
  slot: (g: Game, ctx: CubeContext) => Slot | null;
}

const DAYS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const CASTLING = { short: 'Petit roque', long: 'Grand roque', none: 'Pas de roque' };

const band = (value: number, size: number, format: (from: number) => string): Slot => {
  const from = Math.floor(value / size) * size;
  return { key: String(from), label: format(from), order: from };
};
const steps = (value: number, list: readonly [max: number, label: string][]): Slot => {
  const i = list.findIndex(([max]) => value <= max);
  return { key: String(i), label: list[i][1], order: i };
};
const text = (label: string): Slot => ({ key: label, label });

export const DIMENSIONS: readonly Dimension[] = [
  { key: 'ouverture', label: 'ouverture', group: 'Ouverture', slot: (g) => ({ key: openingFamily(g.opening), label: familyFr(g.opening) }) },
  { key: 'variante', label: 'variante', group: 'Ouverture', slot: (g) => ({ key: g.opening, label: openingFr(g.opening) }) },
  { key: 'couleur', label: 'couleur', group: 'Ouverture', slot: (g) => text(g.color === 'white' ? 'Blancs' : 'Noirs') },
  { key: 'premier', label: 'premier coup des Blancs', group: 'Ouverture', slot: (g) => text(`1. ${sansOf(g)[0]}`) },
  {
    key: 'theorie',
    label: 'longueur du livre',
    group: 'Ouverture',
    slot: (g) => steps(g.bookPlies / 2, [[1, "1 coup au plus"], [2, '2 coups'], [3, '3 coups'], [4, '4 coups'], [6, '5 à 6 coups'], [99, '7 coups et plus']]),
  },
  { key: 'cadence', label: 'cadence', group: 'Moment', slot: (g) => ({ ...text(TIME_CLASS_LABELS[g.timeClass]), order: TIME_CLASSES.indexOf(g.timeClass) }) },
  { key: 'annee', label: 'année', group: 'Moment', slot: (g) => band(new Date(g.date).getFullYear(), 1, String) },
  {
    key: 'mois',
    label: 'mois',
    group: 'Moment',
    slot: (g) => {
      const d = new Date(g.date);
      const k = d.getFullYear() * 12 + d.getMonth();
      return { key: String(k), label: `${MONTHS[d.getMonth()]} ${d.getFullYear()}`, order: k };
    },
  },
  { key: 'jour', label: 'jour de la semaine', group: 'Moment', slot: (g) => ({ ...text(DAYS[new Date(g.date).getDay()]), order: (new Date(g.date).getDay() + 6) % 7 }) },
  { key: 'heure', label: 'heure', group: 'Moment', slot: (g) => band(new Date(g.date).getHours(), 1, (h) => `${h} h`) },
  {
    key: 'seance',
    label: 'rang dans la séance',
    group: 'Moment',
    slot: (g, c) => steps(c.sessions.get(g.id)?.rank ?? 1, [[1, '1re partie'], [2, '2e partie'], [3, '3e partie'], [5, '4e et 5e'], [8, '6e à 8e'], [1e9, '9e et au-delà']]),
  },
  {
    key: 'avant',
    label: 'résultat précédent',
    group: 'Moment',
    slot: (g, c) => {
      const p = c.sessions.get(g.id)?.previous ?? null;
      return p === null ? { key: 'debut', label: 'Début de séance', order: 0 } : { key: p, label: { win: 'Après une victoire', draw: 'Après une nulle', loss: 'Après une défaite' }[p], order: 1 };
    },
  },
  {
    key: 'ecart',
    label: 'écart de classement',
    group: 'Adversaire',
    slot: (g) =>
      g.gap === undefined
        ? null
        : steps(g.gap, [[-100, 'Bien plus faible (−100)'], [-25, 'Plus faible'], [24, 'Même niveau (±24)'], [99, 'Plus fort'], [1e9, 'Bien plus fort (+100)']]),
  },
  { key: 'niveau', label: "niveau de l'adversaire", group: 'Adversaire', slot: (g) => (g.opponentRating ? band(g.opponentRating, 100, (f) => `${f} à ${f + 99}`) : null) },
  { key: 'fin', label: 'fin de partie', group: 'Déroulement', slot: (g) => text(TERMINATION_LABELS[g.termination]) },
  {
    key: 'duree',
    label: 'durée',
    group: 'Déroulement',
    slot: (g) => steps(Math.ceil(sansOf(g).length / 2), [[15, '15 coups au plus'], [25, '16 à 25 coups'], [35, '26 à 35 coups'], [50, '36 à 50 coups'], [1e9, 'Plus de 50 coups']]),
  },
  { key: 'roque', label: 'votre roque', group: 'Déroulement', slot: (g) => text(CASTLING[castling(g, g.color)]) },
  { key: 'roqueadv', label: 'roque adverse', group: 'Déroulement', slot: (g) => text(CASTLING[castling(g, g.color === 'white' ? 'black' : 'white')]) },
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
  { key: 'points', label: 'les points marqués', format: 'percent', help: 'Une victoire vaut 1, une nulle ½.', of: (g) => scoreOf(tally(g)) },
  {
    key: 'ecart',
    label: "l'écart au score attendu",
    format: 'signed',
    help: "Points marqués, moins ceux que prédit l'écart de classement.",
    of: (g) => {
      const p = overPerformance(g);
      return p.n ? p.delta : null;
    },
  },
  { key: 'parties', label: 'le nombre de parties', format: 'number', help: 'Parties jouées.', of: (g) => g.length },
  { key: 'performance', label: 'la performance Elo', format: 'number', help: 'Le niveau auquel correspondent vos résultats.', of: performanceRating },
  { key: 'victoires', label: 'le taux de victoire', format: 'percent', help: 'Sans compter les nulles.', of: (g) => share(g, (x) => x.outcome === 'win') },
  { key: 'nulles', label: 'le taux de nulles', format: 'percent', help: 'Parties nulles.', of: (g) => share(g, (x) => x.outcome === 'draw') },
  { key: 'defaites', label: 'le taux de défaite', format: 'percent', help: 'Parties perdues.', of: (g) => share(g, (x) => x.outcome === 'loss') },
  { key: 'mats', label: 'les victoires par mat', format: 'percent', help: 'Parmi toutes les parties.', of: (g) => share(g, (x) => x.outcome === 'win' && x.termination === 'checkmate') },
  { key: 'temps', label: 'les défaites au temps', format: 'percent', help: 'Parmi toutes les parties.', of: (g) => share(g, (x) => x.outcome === 'loss' && x.termination === 'timeout') },
  { key: 'pendule', label: 'le temps restant au 20e coup', format: 'percent', help: 'Part de votre temps de départ.', of: (g) => average(g.map((x) => clockShare(x, x.color, 20))) },
  { key: 'coups', label: 'la durée moyenne', format: 'decimal', help: 'En coups.', of: (g) => average(g.map((x) => Math.ceil(sansOf(x).length / 2))) },
  { key: 'theorie', label: 'les coups dans le livre', format: 'decimal', help: "Coups joués avant de quitter les positions d'ouverture répertoriées.", of: (g) => average(g.map((x) => x.bookPlies / 2)) },
  { key: 'precision', label: 'la précision', format: 'percent', help: 'Donnée par la plateforme, quand elle existe.', of: (g) => average(g.map((x) => x.accuracy)) },
  { key: 'adversaire', label: "le niveau moyen de l'adversaire", format: 'number', help: 'Classement Elo moyen.', of: (g) => average(g.map((x) => x.opponentRating || null)) },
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
