import { buildAnalysis } from '../engine/analysis';
import type { Game } from '../models';
import { DIMENSIONS, MEASURES, crosstab } from './cube';
import { castling, clockShare, sessions } from './facts';
import { balance, clockProfile, deviations, engineReport, overview, quarters, repertoire } from './opening-report';
import { performanceRating, verdictOf } from './verdict';

let seq = 0;
const game = (o: Partial<Game> = {}): Game => ({
  id: `g${seq++}`, profile: 'p', platform: 'chess.com', url: '', date: new Date(2025, 0, 1, 12).getTime(), timeClass: 'rapid', timeControl: '600', rated: true,
  color: 'white', outcome: 'win', termination: 'checkmate', rating: 1200, opponent: 'x', opponentRating: 1200, gap: 0, moves: 'e4 e5 Nf3', eco: '', opening: 'Italian Game', bookPlies: 2, ...o,
});
const many = (n: number, o: Partial<Game>) => Array.from({ length: n }, () => game(o));
const dim = (k: string) => DIMENSIONS.find((d) => d.key === k)!;
const measure = (k: string) => MEASURES.find((m) => m.key === k)!;

describe('verdicts', () => {
  it('se prononce selon la solidité du résultat', () => {
    expect([2.5, 1.2, 0, -1.2, -3].map((z) => verdictOf({ z, n: 50 }))).toEqual(['!!', '!', '=', '?', '??']);
    expect(verdictOf({ z: 3, n: 4 })).toBe('∞');
  });

  it('estime une performance, même avec un score parfait', () => {
    expect(performanceRating(many(4, {}))).toBeNull();
    expect(performanceRating([...many(5, {}), ...many(5, { outcome: 'loss' })])).toBe(1200);
    expect(performanceRating(many(10, {}))).toBeGreaterThan(1500);
    expect(Number.isFinite(performanceRating(many(10, {}))!)).toBe(true);
  });
});

describe('faits', () => {
  it('lit le roque de chaque camp', () => {
    const g = game({ moves: 'e4 e5 Nf3 Nc6 Bc4 d6 O-O Bd7 d3 Qe7 c3 O-O-O' });
    expect(castling(g, 'white')).toBe('short');
    expect(castling(g, 'black')).toBe('long');
    expect(castling(game(), 'black')).toBe('none');
  });

  it('lit la pendule au bon coup, et rien par correspondance', () => {
    const g = game({ clocks: [600, 590, 540, 480] });
    expect(clockShare(g, 'white', 2)).toBe(90);
    expect(clockShare(g, 'black', 2)).toBe(80);
    expect(clockShare(g, 'white', 3)).toBeNull();
    expect(clockShare(game({ timeControl: '1/86400', clocks: [1, 1] }), 'white', 1)).toBeNull();
  });

  it('découpe les séances', () => {
    const t = new Date(2025, 0, 1, 12).getTime();
    const [c, b, a] = [game({ date: t + 9e6 }), game({ date: t + 1.2e6 }), game({ date: t, outcome: 'loss' })];
    const s = sessions([c, b, a]);
    expect([a, b, c].map((g) => s.get(g.id))).toEqual([{ rank: 1, previous: null }, { rank: 2, previous: 'loss' }, { rank: 1, previous: null }]);
  });
});

describe('Labo', () => {
  const ctx = { sessions: new Map() };

  it('croise deux critères et masque les groupes trop petits', () => {
    const games = [...many(4, {}), ...many(4, { color: 'black', outcome: 'loss' }), ...many(5, { opening: 'French Defense', outcome: 'draw' }), game({ opening: 'Bird Opening' })];
    const { rows, columns, hidden } = crosstab(games, measure('points'), dim('ouverture'), dim('couleur'), 3, ctx);
    expect(hidden).toBe(1);
    expect(columns.map((c) => c.label)).toEqual(['Blancs', 'Noirs']);
    const italian = rows.find((r) => r.slot.label === 'Partie italienne')!;
    expect(italian.value).toBe(50);
    expect(italian.cells.map((c) => c.value)).toEqual([100, 0]);
    expect(rows.find((r) => r.slot.key === 'French Defense')!.cells[1].value).toBeNull();
  });

  it('garde l’ordre naturel des heures, classe les ouvertures par valeur', () => {
    const at = (h: number, o: Partial<Game> = {}) => game({ date: new Date(2025, 0, 1, h).getTime(), ...o });
    expect(crosstab([at(20), at(9), at(9)], measure('parties'), dim('heure'), null, 1, ctx).rows.map((r) => r.slot.label)).toEqual(['9 h', '20 h']);
    expect(crosstab([at(1), at(1, { opening: 'French Defense' }), at(1, { opening: 'French Defense' })], measure('parties'), dim('ouverture'), null, 1, ctx).rows[0].slot.key).toBe('French Defense');
  });

  it('chaque mesure et chaque critère supportent une partie incomplète', () => {
    const bare = [game({ gap: undefined, opponentRating: 0, clocks: undefined, accuracy: undefined, moves: 'e4', bookPlies: 0 })];
    for (const d of DIMENSIONS) for (const m of MEASURES) expect(() => crosstab(bare, m, d, dim('couleur'), 1, ctx)).not.toThrow();
  });
});

describe('fiche d’ouverture', () => {
  it('range l’arbre du répertoire en parts', () => {
    const cells = repertoire([game({ moves: 'e4 e5 Nf3' }), game({ moves: 'e4 c5' }), game({ moves: 'e4 e5 f4' }), game({ moves: 'd4 d5' })], [], 2);
    expect(cells.map((c) => [c.line.join(' '), c.from, c.size, c.depth])).toEqual([['e4', 0, 0.75, 0], ['e4 e5', 0, 0.5, 1], ['e4 c5', 0.5, 0.25, 1], ['d4', 0.75, 0.25, 0], ['d4 d5', 0.75, 0.25, 1]]);
    expect(repertoire([game()], ['c4'], 3)).toEqual([]);
  });

  it('résume, avec la meilleure victoire et la pire défaite', () => {
    const o = overview([game({ opponentRating: 1500, gap: 300 }), game({ opponentRating: 1100, gap: -100, outcome: 'loss' }), game({ color: 'black', outcome: 'draw' })]);
    expect([o.bestWin?.opponentRating, o.worstLoss?.opponentRating, o.score, o.bySide.length]).toEqual([1500, 1100, 50, 2]);
  });

  it('cumule les points face à l’attendu', () => {
    const t = (d: number) => new Date(2025, 0, d).getTime();
    expect(balance([game({ date: t(3), outcome: 'loss' }), game({ date: t(1) }), game({ date: t(2) })]).map((p) => p.value)).toEqual([0.5, 1, 0.5]);
    expect(quarters([game({ date: t(3) }), game({ date: new Date(2025, 6, 1).getTime() })]).map((q) => q.label)).toEqual(['juil. – sept. 2025', 'janv. – mars 2025']);
  });

  it('dit qui quitte le livre', () => {
    const white = many(3, { moves: 'e4 e5 Qh5 Nc6', bookPlies: 2 });
    const black = many(2, { moves: 'e4 h5 d4', bookPlies: 1 });
    const d = deviations([...white, ...black, game({ bookPlies: 0 })]);
    expect(d.mineShare).toBe(60);
    expect(d.list.map((x) => [x.san, x.mine, x.n])).toEqual([['Qh5', true, 3], ['h5', false, 2]]);
  });

  it('suit la pendule des deux camps', () => {
    const clocks = Array.from({ length: 10 }, (_, i) => (i % 2 ? 300 : 540));
    expect(clockProfile(many(3, { clocks }))).toEqual([{ move: 5, mine: 90, theirs: 50, n: 3 }]);
  });

  it('regroupe une même erreur répétée', () => {
    const evals = [{ cp: 0, depth: 1, best: 'd2d4' }, { cp: -400, depth: 1 }, { cp: -400, depth: 1 }];
    const a = buildAnalysis(['g4', 'e5'], ['g2g4', 'e7e5'], evals, 0, 1);
    const r = engineReport([game({ moves: 'g4 e5' }), game({ moves: 'g4 e5' }), game()], new Map([[a.key, a]]));
    expect(r.games).toBe(2);
    expect(r.mistakes).toHaveLength(1);
    expect(r.mistakes[0]).toMatchObject({ san: 'g4', best: 'd2d4', line: [] });
    expect(r.mistakes[0].games).toHaveLength(2);
  });
});
