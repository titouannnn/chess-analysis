import type { Color, Game, Outcome } from '../models';

const movesOf = new WeakMap<Game, string[]>();

/** Coups de la partie, découpés une seule fois. */
export function sansOf(g: Game): string[] {
  let list = movesOf.get(g);
  if (!list) movesOf.set(g, (list = g.moves.split(' ')));
  return list;
}

export type Castling = 'short' | 'long' | 'none';

export function castling(g: Game, color: Color): Castling {
  const sans = sansOf(g);
  for (let i = color === 'white' ? 0 : 1; i < sans.length; i += 2) {
    if (sans[i].startsWith('O-O-O')) return 'long';
    if (sans[i].startsWith('O-O')) return 'short';
  }
  return 'none';
}

/** Temps de départ en secondes ; null par correspondance. */
export function baseTime(g: Game): number | null {
  const m = /^(\d+)(?:\+\d+)?$/.exec(g.timeControl);
  return m && +m[1] > 0 ? +m[1] : null;
}

/** Part du temps de départ restant après le n-ième coup d'un camp, en pourcentage. */
export function clockShare(g: Game, color: Color, move: number): number | null {
  const base = baseTime(g);
  const clock = g.clocks?.[(move - 1) * 2 + (color === 'white' ? 0 : 1)];
  return base && clock !== undefined ? (clock / base) * 100 : null;
}

export interface SessionFact {
  /** Rang de la partie dans la séance, à partir de 1. */
  rank: number;
  previous: Outcome | null;
}

/** Plus d'une heure et demie entre deux fins de partie : nouvelle séance. */
const SESSION_GAP = 90 * 60_000;

/** `games` est trié du plus récent au plus ancien. */
export function sessions(games: readonly Game[]): Map<string, SessionFact> {
  const out = new Map<string, SessionFact>();
  let rank = 0;
  for (let i = games.length - 1; i >= 0; i--) {
    const previous = games[i + 1];
    const same = previous !== undefined && games[i].date - previous.date < SESSION_GAP;
    rank = same ? rank + 1 : 1;
    out.set(games[i].id, { rank, previous: same ? previous.outcome : null });
  }
  return out;
}
