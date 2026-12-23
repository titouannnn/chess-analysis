import { buildAnalysis } from '../engine/analysis';
import type { Game } from '../models';
import { phaseStats } from './phases';

it('compte les erreurs du joueur, pas celles de son adversaire', () => {
  const evals = [{ cp: 0, depth: 1 }, { cp: 0, depth: 1 }, { cp: 600, depth: 1 }];
  const a = buildAnalysis(['e4', 'f6'], ['e2e4', 'f7f6'], evals, 0, 1);
  const game = (color: 'white' | 'black') => ({ moves: 'e4 f6', color }) as Game;
  const map = new Map([[a.key, a]]);
  expect(phaseStats([game('white')], map).phases[0]).toMatchObject({ phase: 'opening', moves: 1, errors: 0, accuracy: 100 });
  expect(phaseStats([game('black')], map).phases[0]).toMatchObject({ moves: 1, errors: 1 });
  expect(phaseStats([{ moves: 'd4', color: 'white' } as Game], map).games).toBe(0);
});
