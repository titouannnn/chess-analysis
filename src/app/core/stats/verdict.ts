import { labels } from '../i18n';
import type { Game } from '../models';
import { overPerformance, scoreOf, tally } from './stats';

/** Annotations de la notation d'échecs, appliquées aux résultats. */
export type Verdict = '!!' | '!' | '=' | '?' | '??' | '∞';

export const VERDICT_LABELS: Record<Verdict, string> = labels({
  '!!': 'Far better than expected',
  '!': 'Better than expected',
  '=': 'As expected',
  '?': 'Worse than expected',
  '??': 'Far worse than expected',
  '∞': 'Too few games to tell',
});

export const MIN_FOR_VERDICT = 8;

/** Le verdict dépend de la solidité statistique (z), pas seulement de l'écart. */
export function verdictOf({ z, n }: { z: number; n: number }): Verdict {
  if (n < MIN_FOR_VERDICT) return '∞';
  if (z >= 2) return '!!';
  if (z >= 1) return '!';
  if (z <= -2) return '??';
  if (z <= -1) return '?';
  return '=';
}

/** Niveau auquel vos résultats correspondent : classement moyen adverse, corrigé du score. */
export function performanceRating(games: readonly Game[]): number | null {
  const rated = games.filter((g) => g.opponentRating);
  if (rated.length < 5) return null;
  const average = rated.reduce((s, g) => s + g.opponentRating, 0) / rated.length;
  // Un score parfait donnerait l'infini : on retire une demi-partie de chaque côté.
  const t = tally(rated);
  const share = (t.win + t.draw / 2 + 0.5) / (rated.length + 1);
  return Math.round(average + 400 * Math.log10(share / (1 - share)));
}

export interface Summary {
  n: number;
  score: number;
  delta: number;
  z: number;
  verdict: Verdict;
}

export function summarize(games: readonly Game[]): Summary {
  const { delta, z, n } = overPerformance(games);
  return { n: games.length, score: scoreOf(tally(games)), delta, z, verdict: verdictOf({ z, n }) };
}
