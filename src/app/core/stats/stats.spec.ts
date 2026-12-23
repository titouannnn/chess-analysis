import type { Game } from '../models';
import { activity, afterLoss, fillGaps, byOpponentStrength, explore, insights, monthly, openingStats, ratingSeries, scoreOf, streaks, tally, weekHeatmap } from './stats';

let seq = 0;
const game = (o: Partial<Game> = {}): Game => ({
  id: String(seq++), profile: 'p', platform: 'chess.com', url: '', date: new Date(2025, 0, 1, 12).getTime(), timeClass: 'rapid',
  timeControl: '600', rated: true, color: 'white', outcome: 'win', termination: 'checkmate', rating: 1200, opponent: 'x',
  opponentRating: 1200, gap: 0, moves: 'e4 e5 Nf3', eco: 'C40', opening: "King's Knight Opening", bookPlies: 3, ...o,
});
const repeat = (n: number, o: Partial<Game>) => Array.from({ length: n }, () => game(o));

describe('statistiques', () => {
  it('compte les points comme en tournoi', () => {
    const t = tally([game(), game({ outcome: 'draw' }), game({ outcome: 'loss' }), game({ outcome: 'loss' })]);
    expect(t).toEqual({ win: 1, draw: 1, loss: 2, total: 4 });
    expect(scoreOf(t)).toBe(37.5);
    expect(scoreOf(tally([]))).toBe(0);
  });

  it('garde le dernier classement du jour, dans l’ordre chronologique', () => {
    const d = (day: number, h: number) => new Date(2025, 0, day, h).getTime();
    const games = [game({ date: d(2, 9), rating: 1230 }), game({ date: d(1, 20), rating: 1210 }), game({ date: d(1, 10), rating: 1190 }), game({ date: d(1, 9), rating: 900, timeClass: 'blitz' })];
    expect(ratingSeries(games, 'rapid').map((p) => p.rating)).toEqual([1210, 1230]);
  });

  it('remplit les mois sans partie', () => {
    const m = monthly([game({ date: new Date(2025, 2, 3).getTime() }), game({ date: new Date(2024, 11, 3).getTime() })]);
    expect(m.map((b) => [b.title, b.total])).toEqual([['déc. 2024', 1], ['janv. 2025', 0], ['févr. 2025', 0], ['mars 2025', 1]]);
  });

  it('place les parties par jour et tranche horaire', () => {
    const cell = weekHeatmap([game({ date: new Date(2025, 0, 5, 23, 30).getTime() })]).find((c) => c.total)!;
    expect([cell.day, cell.slot]).toEqual([6, 7]);
  });

  it('mesure les séries', () => {
    const o = (...x: Game['outcome'][]) => x.map((outcome) => game({ outcome }));
    expect(streaks(o('win', 'win', 'loss', 'loss', 'loss', 'win'))).toEqual({ current: { outcome: 'win', length: 2 }, bestWin: 2, worstLoss: 3 });
    expect(streaks([]).current).toBeNull();
  });

  it('trouve les parties enchaînées après une défaite', () => {
    const t0 = new Date(2025, 0, 1, 12).getTime();
    const games = [game({ date: t0 + 6e7 }), game({ date: t0 + 12e5, id: 'revanche' }), game({ date: t0, outcome: 'loss' })];
    expect(afterLoss(games).map((g) => g.id)).toEqual(['revanche']);
  });

  it('classe les adversaires par écart de niveau', () => {
    const b = byOpponentStrength([game({ gap: 100 }), game({ gap: -24 }), game({ gap: -25 }), game({ gap: undefined })]);
    expect(b.map((x) => x.total)).toEqual([1, 0, 1, 1, 0]);
  });

  it('retrouve l’écart de classement d’avant la partie', () => {
    // 1200 contre 1200 : +8 pour le vainqueur, −8 pour l'autre.
    const games = fillGaps([
      game({ gap: undefined, rating: 1208, opponentRating: 1192, outcome: 'win' }),
      game({ gap: undefined, rating: 1200, opponentRating: 1300, outcome: 'draw' }),
      game({ gap: 40, rating: 1500, opponentRating: 1200 }),
    ]);
    expect(games.map((g) => g.gap)).toEqual([0, 100, 40]);
  });

  it('passe à la semaine sur une courte période', () => {
    const at = (m: number, d: number) => game({ date: new Date(2025, m, d, 20).getTime() });
    const { unit, buckets } = activity([at(3, 2), at(2, 17), at(2, 16)]);
    expect(unit).toBe('semaine');
    expect(buckets.map((b) => [b.label, b.total])).toEqual([['10 mars', 1], ['17 mars', 1], ['24 mars', 0], ['31 mars', 1]]);
    expect(activity([at(8, 1), at(0, 1)]).unit).toBe('mois');
    expect(activity([]).buckets).toEqual([]);
  });

  it('regroupe les variantes par famille', () => {
    const s = openingStats([game({ opening: 'Italian Game: Evans Gambit' }), game({ opening: 'Italian Game', outcome: 'loss' }), game({ opening: 'French Defense' })]);
    expect(s[0]).toMatchObject({ name: 'Italian Game', total: 2, win: 1, loss: 1 });
    expect(s[0].variations).toHaveLength(2);
  });

  it('explore les suites sans confondre les préfixes', () => {
    const games = [game({ moves: 'e4 e5' }), game({ moves: 'e4 e6' }), game({ moves: 'e4' }), game({ moves: 'd4 d5' })];
    expect(explore(games, ['e4']).here.total).toBe(3);
    expect(explore(games, ['e4']).moves.map((m) => m.san)).toEqual(['e5', 'e6']);
    expect(explore([game({ moves: 'Nf3 d5' })], ['Nf'])).toMatchObject({ here: { total: 0 } });
    expect(explore(games, []).moves[0]).toMatchObject({ san: 'e4', total: 3 });
  });

  it('ne tire de constats que des écarts nets', () => {
    const noise = [...repeat(20, { outcome: 'win' }), ...repeat(20, { outcome: 'loss' })];
    expect(insights(noise, (n) => n)).toEqual([]);
    const strong = [...noise, ...repeat(18, { opening: 'Italian Game', outcome: 'win' }), ...repeat(18, { opening: 'French Defense', color: 'black', outcome: 'loss' })];
    const found = insights(strong, (n) => n);
    expect(found.find((i) => i.title.startsWith('Italian'))?.tone).toBe('good');
    expect(found.find((i) => i.title.startsWith('French'))).toMatchObject({ tone: 'bad', opening: { name: 'French Defense', color: 'black' } });
  });
});
