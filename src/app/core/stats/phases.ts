import { INITIAL_FEN, playSans } from '../chess/position';
import { GameAnalysis, Phase, phaseOf } from '../engine/analysis';
import type { Game } from '../models';

export interface PhaseStat {
  phase: Phase;
  moves: number;
  /** Erreurs et gaffes du joueur. */
  errors: number;
  accuracy: number;
}

const phasesOf = new WeakMap<GameAnalysis, Phase[]>();

/** Phase de chaque position où un coup a été joué ; mémorisé, car il faut rejouer la partie. */
function phases(a: GameAnalysis): Phase[] {
  let list = phasesOf.get(a);
  if (!list) {
    const fens = [INITIAL_FEN, ...playSans(a.key.split(' ')).map((m) => m.fen)];
    list = a.reports.map((_, i) => phaseOf(fens[i], i));
    phasesOf.set(a, list);
  }
  return list;
}

/** Qualité de jeu par phase, sur les parties déjà analysées. */
export function phaseStats(games: readonly Game[], analyses: ReadonlyMap<string, GameAnalysis>): { games: number; phases: PhaseStat[] } {
  const totals: Record<Phase, { moves: number; errors: number; sum: number }> = {
    opening: { moves: 0, errors: 0, sum: 0 },
    middlegame: { moves: 0, errors: 0, sum: 0 },
    endgame: { moves: 0, errors: 0, sum: 0 },
  };
  let count = 0;
  for (const g of games) {
    const a = analyses.get(g.moves);
    if (!a) continue;
    count++;
    const list = phases(a);
    for (let i = g.color === 'white' ? 0 : 1; i < a.reports.length; i += 2) {
      const t = totals[list[i]];
      const r = a.reports[i];
      t.moves++;
      t.sum += r.accuracy;
      if (r.class === 'mistake' || r.class === 'blunder') t.errors++;
    }
  }
  return {
    games: count,
    phases: (Object.keys(totals) as Phase[]).map((phase) => {
      const t = totals[phase];
      return { phase, moves: t.moves, errors: t.errors, accuracy: t.moves ? t.sum / t.moves : 0 };
    }),
  };
}
