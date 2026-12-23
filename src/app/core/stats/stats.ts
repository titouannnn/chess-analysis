import { openingFamily } from '../chess/openings';
import type { Color, Game, Outcome, Termination, TimeClass } from '../models';

export interface Tally {
  win: number;
  draw: number;
  loss: number;
  total: number;
}

export const emptyTally = (): Tally => ({ win: 0, draw: 0, loss: 0, total: 0 });

export function addTo(t: Tally, outcome: Outcome): void {
  t[outcome]++;
  t.total++;
}

export function tally(games: readonly Game[]): Tally {
  const t = emptyTally();
  for (const g of games) addTo(t, g.outcome);
  return t;
}

/** Points marqués (victoire 1, nulle ½), en pourcentage. */
export const scoreOf = (t: Tally): number => (t.total ? ((t.win + t.draw / 2) / t.total) * 100 : 0);

/** Score attendu par la formule Elo, entre 0 et 1. */
export const expectedScore = (gap: number): number => 1 / (1 + 10 ** (gap / 400));

/** Variation habituelle entre joueurs de même niveau, faute de mieux. */
const TYPICAL_CHANGE: Record<Outcome, number> = { win: 8, draw: 0, loss: -8 };

/**
 * Chess.com ne donne que les classements d'après partie : un adversaire battu y paraît
 * toujours plus faible qu'il ne l'était. On retrouve l'écart initial grâce à la partie
 * précédente dans la même cadence. `games` est trié du plus récent au plus ancien.
 */
export function fillGaps(games: Game[]): Game[] {
  const previous = new Map<TimeClass, number>();
  for (let i = games.length - 1; i >= 0; i--) {
    const g = games[i];
    if (g.gap === undefined && g.rating && g.opponentRating) {
      const before = previous.get(g.timeClass);
      let change = g.rated ? g.rating - (before ?? NaN) : 0;
      // Première partie, ou trou dans l'historique.
      if (Number.isNaN(change) || Math.abs(change) > 60) change = TYPICAL_CHANGE[g.outcome];
      // Ce que l'un gagne, l'autre le perd à peu près.
      g.gap = g.opponentRating + change - (g.rating - change);
    }
    if (g.rated && g.rating) previous.set(g.timeClass, g.rating);
  }
  return games;
}

const POINTS: Record<Outcome, number> = { win: 1, draw: 0.5, loss: 0 };

/** Écart moyen entre score réel et score attendu, avec sa solidité statistique. */
export function overPerformance(games: readonly Game[]): { delta: number; z: number; n: number } {
  let diff = 0;
  let variance = 0;
  let n = 0;
  for (const g of games) {
    if (g.gap === undefined) continue;
    const e = expectedScore(g.gap);
    diff += POINTS[g.outcome] - e;
    variance += e * (1 - e);
    n++;
  }
  return n ? { delta: (diff / n) * 100, z: diff / Math.sqrt(variance || 1), n } : { delta: 0, z: 0, n: 0 };
}

/* ---------- Classement ---------- */

export interface RatingPoint {
  date: number;
  rating: number;
}

const dayKey = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

/** Dernier classement de chaque journée jouée. `games` est trié du plus récent au plus ancien. */
export function ratingSeries(games: readonly Game[], timeClass: TimeClass): RatingPoint[] {
  const out: RatingPoint[] = [];
  let last = '';
  for (const g of games) {
    if (g.timeClass !== timeClass || !g.rated || !g.rating) continue;
    const key = dayKey(g.date);
    if (key === last) continue;
    last = key;
    out.push({ date: g.date, rating: g.rating });
  }
  return out.reverse();
}

/** La cadence la plus jouée. */
export function mainTimeClass(games: readonly Game[]): TimeClass | null {
  const count = new Map<TimeClass, number>();
  for (const g of games) count.set(g.timeClass, (count.get(g.timeClass) ?? 0) + 1);
  let best: TimeClass | null = null;
  for (const [tc, n] of count) if (!best || n > count.get(best)!) best = tc;
  return best;
}

/* ---------- Activité ---------- */

export interface Bucket extends Tally {
  key: string;
  label: string;
  /** Forme longue, pour les infobulles. */
  title: string;
}

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

const WEEK = 7 * 86_400_000;

/** Lundi de la semaine, à midi pour ignorer les changements d'heure. */
function mondayOf(ms: number): number {
  const d = new Date(ms);
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

function weekly(games: readonly Game[]): Bucket[] {
  const byWeek = new Map<number, Tally>();
  for (const g of games) {
    const k = Math.round(mondayOf(g.date) / WEEK);
    let t = byWeek.get(k);
    if (!t) byWeek.set(k, (t = emptyTally()));
    addTo(t, g.outcome);
  }
  const first = mondayOf(games[games.length - 1].date);
  const out: Bucket[] = [];
  for (const d = new Date(first); d.getTime() <= mondayOf(games[0].date); d.setDate(d.getDate() + 7)) {
    const label = `${d.getDate()} ${MONTHS[d.getMonth()]}`;
    out.push({ key: `s${out.length}`, label, title: `Semaine du ${label}`, ...(byWeek.get(Math.round(d.getTime() / WEEK)) ?? emptyTally()) });
  }
  return out;
}

/** Activité par semaine sur une courte période, par mois au-delà. `games` est trié du plus récent au plus ancien. */
export function activity(games: readonly Game[]): { unit: 'semaine' | 'mois'; buckets: Bucket[]; partial: boolean } {
  const span = games.length ? games[0].date - games[games.length - 1].date : 0;
  if (games.length && span < 130 * 86_400_000) return { unit: 'semaine', buckets: weekly(games), partial: false };
  const buckets = monthly(games);
  return { unit: 'mois', buckets, partial: buckets.reduce((n, b) => n + b.total, 0) < games.length };
}

/** Parties par mois, mois vides compris, sur les `max` derniers mois de la période. */
export function monthly(games: readonly Game[], max = 24): Bucket[] {
  if (games.length === 0) return [];
  const byMonth = new Map<number, Tally>();
  for (const g of games) {
    const d = new Date(g.date);
    const k = d.getFullYear() * 12 + d.getMonth();
    let t = byMonth.get(k);
    if (!t) byMonth.set(k, (t = emptyTally()));
    addTo(t, g.outcome);
  }
  const keys = [...byMonth.keys()];
  const last = Math.max(...keys);
  const first = Math.max(Math.min(...keys), last - max + 1);
  const out: Bucket[] = [];
  for (let k = first; k <= last; k++) {
    const year = Math.floor(k / 12);
    const month = MONTHS[k % 12];
    out.push({ key: String(k), label: month, title: `${month} ${year}`, ...(byMonth.get(k) ?? emptyTally()) });
  }
  return out;
}

export const WEEKDAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const WEEKDAYS_LONG = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
/** Tranches de 3 h, de 0 h à 24 h. */
export const SLOTS = [0, 3, 6, 9, 12, 15, 18, 21];

export interface HeatCell extends Tally {
  day: number;
  slot: number;
  title: string;
}

export function weekHeatmap(games: readonly Game[]): HeatCell[] {
  const cells: HeatCell[] = WEEKDAYS_LONG.flatMap((name, day) =>
    SLOTS.map((h, slot) => ({ day, slot, title: `${name}, ${h} h – ${h + 3} h`, ...emptyTally() })),
  );
  for (const g of games) {
    const d = new Date(g.date);
    addTo(cells[((d.getDay() + 6) % 7) * SLOTS.length + Math.floor(d.getHours() / 3)], g.outcome);
  }
  return cells;
}

/* ---------- Fins de partie ---------- */

export function terminations(games: readonly Game[], outcome: Outcome): { reason: Termination; count: number }[] {
  const count = new Map<Termination, number>();
  for (const g of games) if (g.outcome === outcome) count.set(g.termination, (count.get(g.termination) ?? 0) + 1);
  return [...count].map(([reason, n]) => ({ reason, count: n })).sort((a, b) => b.count - a.count);
}

/* ---------- Adversaires ---------- */

const DIFFS: [string, string, (d: number) => boolean][] = [
  ['+100', 'Plus fort de 100 points ou plus', (d) => d >= 100],
  ['+25 à +99', 'Un peu plus fort', (d) => d >= 25 && d < 100],
  ['±24', 'De même niveau', (d) => d > -25 && d < 25],
  ['−25 à −99', 'Un peu moins fort', (d) => d <= -25 && d > -100],
  ['−100', 'Moins fort de 100 points ou plus', (d) => d <= -100],
];

export function byOpponentStrength(games: readonly Game[]): Bucket[] {
  const out = DIFFS.map(([label, title]) => ({ key: label, label, title, ...emptyTally() }));
  for (const g of games) {
    if (g.gap === undefined) continue;
    const i = DIFFS.findIndex(([, , test]) => test(g.gap!));
    if (i >= 0) addTo(out[i], g.outcome);
  }
  return out;
}

/* ---------- Séries ---------- */

export interface Streaks {
  current: { outcome: Outcome; length: number } | null;
  bestWin: number;
  worstLoss: number;
}

export function streaks(games: readonly Game[]): Streaks {
  let current: Streaks['current'] = null;
  let run = { outcome: null as Outcome | null, length: 0 };
  const best = { win: 0, draw: 0, loss: 0 };
  games.forEach((g, i) => {
    run = run.outcome === g.outcome ? { outcome: g.outcome, length: run.length + 1 } : { outcome: g.outcome, length: 1 };
    best[g.outcome] = Math.max(best[g.outcome], run.length);
    if (run.length === i + 1) current = { outcome: g.outcome, length: run.length };
  });
  return { current, bestWin: best.win, worstLoss: best.loss };
}

/** Une heure pour relancer, plus la durée d'une partie (les dates sont celles de fin). */
const REMATCH_WINDOW = 80 * 60_000;

/** Parties jouées dans l'heure qui suit une défaite. `games` est trié du plus récent au plus ancien. */
export function afterLoss(games: readonly Game[]): Game[] {
  return games.filter((g, i) => {
    const prev = games[i + 1];
    return prev && prev.outcome === 'loss' && g.date - prev.date < REMATCH_WINDOW;
  });
}

/* ---------- Ouvertures ---------- */

export interface OpeningStat extends Tally {
  name: string;
  score: number;
  /** Écart au score attendu, en points de pourcentage. */
  delta: number;
  z: number;
  lastPlayed: number;
  variations: OpeningStat[];
}

function openingStat(name: string, games: readonly Game[]): OpeningStat {
  const t = tally(games);
  const perf = overPerformance(games);
  return { name, ...t, score: scoreOf(t), delta: perf.delta, z: perf.z, lastPlayed: Math.max(...games.map((g) => g.date)), variations: [] };
}

const groupBy = <K>(games: readonly Game[], key: (g: Game) => K): Map<K, Game[]> => {
  const map = new Map<K, Game[]>();
  for (const g of games) {
    const k = key(g);
    const list = map.get(k);
    if (list) list.push(g);
    else map.set(k, [g]);
  }
  return map;
};

export function openingStats(games: readonly Game[]): OpeningStat[] {
  return [...groupBy(games, (g) => openingFamily(g.opening))]
    .map(([family, list]) => {
      const stat = openingStat(family, list);
      stat.variations = [...groupBy(list, (g) => g.opening)]
        .map(([name, sub]) => openingStat(name, sub))
        .sort((a, b) => b.total - a.total);
      return stat;
    })
    .sort((a, b) => b.total - a.total);
}

export interface MoveStat extends Tally {
  san: string;
  score: number;
}

/** Suites jouées depuis une séquence de coups, avec les résultats du joueur. */
export function explore(games: readonly Game[], line: readonly string[]): { here: Tally; moves: MoveStat[]; games: Game[] } {
  const prefix = line.join(' ');
  const here = emptyTally();
  const moves = new Map<string, Tally>();
  const matching: Game[] = [];
  for (const g of games) {
    if (prefix && !(g.moves.startsWith(prefix) && (g.moves.length === prefix.length || g.moves[prefix.length] === ' '))) continue;
    addTo(here, g.outcome);
    matching.push(g);
    const from = prefix ? prefix.length + 1 : 0;
    if (from >= g.moves.length) continue;
    const end = g.moves.indexOf(' ', from);
    const san = g.moves.slice(from, end < 0 ? undefined : end);
    let t = moves.get(san);
    if (!t) moves.set(san, (t = emptyTally()));
    addTo(t, g.outcome);
  }
  return {
    here,
    games: matching,
    moves: [...moves].map(([san, t]) => ({ san, ...t, score: scoreOf(t) })).sort((a, b) => b.total - a.total),
  };
}

/* ---------- Constats ---------- */

export interface Insight {
  tone: 'good' | 'bad';
  title: string;
  detail: string;
  /** Ouverture concernée, pour proposer un entraînement. */
  opening?: { name: string; color: Color };
  /** Force du constat, pour le tri. */
  weight: number;
}

const pct = (n: number): string => `${Math.round(n)}\u202f%`;
/** « 62 % des points sur 40 parties, contre 51 % attendus face à ces adversaires. » */
const versus = (score: number, delta: number, n: number, when = ''): string =>
  `${pct(score)} des points${when} sur ${n} parties, contre ${pct(score - delta)} attendus face à ces adversaires.`;

/**
 * Constats tirés des parties filtrées. Chacun compare le score réel au score attendu
 * selon l'Elo, et n'est retenu que s'il dépasse le bruit statistique.
 */
export function insights(games: readonly Game[], translate: (name: string) => string): Insight[] {
  const out: Insight[] = [];
  const base = overPerformance(games).delta;
  const consider = (
    list: readonly Game[],
    min: number,
    make: (good: boolean, delta: number, score: number) => Pick<Insight, 'title' | 'detail' | 'opening'>,
  ) => {
    if (list.length < min) return;
    const perf = overPerformance(list);
    if (perf.n < min) return;
    const delta = perf.delta - base;
    const z = perf.z - (base / 100) * perf.n / Math.sqrt(perf.n / 4);
    if (Math.abs(z) < 1.5 || Math.abs(delta) < 5) return;
    out.push({ tone: delta > 0 ? 'good' : 'bad', weight: Math.abs(z), ...make(delta > 0, delta, scoreOf(tally(list))) });
  };

  for (const color of ['white', 'black'] as const) {
    const side = color === 'white' ? 'les Blancs' : 'les Noirs';
    const mine = games.filter((g) => g.color === color);
    for (const [family, list] of groupBy(mine, (g) => openingFamily(g.opening))) {
      if (family === 'Unknown') continue;
      consider(list, 15, (good, delta, score) => ({
        title: `${translate(family)} avec ${side}`,
        detail: versus(score, delta, list.length),
        opening: { name: family, color },
      }));
    }
    consider(mine, 40, (good, delta, score) => ({
      title: `Vous êtes ${good ? 'à l’aise' : 'en difficulté'} avec ${side}`,
      detail: versus(score, delta, mine.length),
    }));
  }

  consider(afterLoss(games), 25, (good, delta, score) => ({
    title: good ? 'Vous rebondissez après une défaite' : 'Attention aux revanches à chaud',
    detail: versus(score, delta, afterLoss(games).length, " dans l'heure suivante"),
  }));

  const slots: [string, (h: number) => boolean][] = [
    ['le matin (6 h – 12 h)', (h) => h >= 6 && h < 12],
    ["l'après-midi (12 h – 18 h)", (h) => h >= 12 && h < 18],
    ['le soir (18 h – 24 h)', (h) => h >= 18],
    ['la nuit (0 h – 6 h)', (h) => h < 6],
  ];
  for (const [label, test] of slots) {
    const list = games.filter((g) => test(new Date(g.date).getHours()));
    consider(list, 25, (good, delta, score) => ({
      title: `Vous jouez ${good ? 'mieux' : 'moins bien'} ${label}`,
      detail: versus(score, delta, list.length),
    }));
  }

  const losses = games.filter((g) => g.outcome === 'loss' && g.timeClass !== 'daily');
  const flagged = losses.filter((g) => g.termination === 'timeout').length;
  if (losses.length >= 20 && flagged / losses.length > 0.25) {
    out.push({
      tone: 'bad',
      weight: (flagged / losses.length) * 6,
      title: 'La pendule vous coûte des points',
      detail: `${pct((flagged / losses.length) * 100)} de vos défaites viennent du temps. Essayez une cadence avec incrément.`,
    });
  }
  return out.sort((a, b) => b.weight - a.weight);
}
