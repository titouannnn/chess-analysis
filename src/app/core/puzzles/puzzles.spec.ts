import { Puzzle, decode, newProgress, pick, record } from './puzzles';

const puzzle = (id: string, rating: number, o: Partial<Puzzle> = {}): Puzzle => ({ id, fen: '', moves: [], rating, themes: ['fork'], opening: 'italian_game', ...o });
const any = { theme: null, openings: null, difficulty: 'normal' as const };

describe('puzzles', () => {
  it('fait évoluer le classement et la série', () => {
    const p0 = newProgress(1200);
    const p1 = record(p0, puzzle('a', 1200), true);
    expect(p1).toMatchObject({ rating: 1220, played: 1, solved: 1, streak: 1, bestStreak: 1, seen: ['a'] });
    const p2 = record(p1, puzzle('b', 1200), false);
    expect(p2.rating).toBeLessThan(1200 + 20);
    expect(p2).toMatchObject({ streak: 0, bestStreak: 1, played: 2, solved: 1 });
  });

  it('borne le classement de départ', () => {
    expect(newProgress(3000).rating).toBe(2400);
    expect(newProgress(100).rating).toBe(600);
  });

  it('choisit près du niveau et évite ce qui a été vu', () => {
    const all = [...Array.from({ length: 20 }, (_, i) => puzzle(`p${i}`, 1200 + i)), puzzle('loin', 2500)];
    const progress = { ...newProgress(1200), seen: ['p0'] };
    for (const r of [0, 0.5, 0.99]) expect(pick(all, any, progress, () => r)!.rating).toBeLessThan(1220);
    expect(pick(all, any, progress, () => 0)!.id).toBe('p1');
    expect(pick(all, { ...any, difficulty: 'hard' }, progress, () => 0)!.rating).toBeGreaterThan(1215);
  });

  it('filtre par thème et ouverture', () => {
    const all = [puzzle('a', 1200), puzzle('b', 1200, { themes: ['pin'], opening: 'french_defense' })];
    expect(pick(all, { ...any, theme: 'pin' }, newProgress(1200))!.id).toBe('b');
    expect(pick(all, { ...any, openings: ['italian_game'] }, newProgress(1200))!.id).toBe('a');
    expect(pick(all, { ...any, theme: 'pin', openings: ['italian_game'] }, newProgress(1200))).toBeNull();
  });

  it('repropose un puzzle quand tout a été vu', () => {
    const all = [puzzle('a', 1200), puzzle('b', 1200)];
    expect(pick(all, any, { ...newProgress(1200), seen: ['a', 'b'] })!.id).toBe('a');
  });

  it('décode le fichier compact', () => {
    const [p] = decode({ themes: ['fork', 'pin'], openings: ['Kings_Pawn_Game'], rows: [['x', 'fen', 'e2e4 e7e5', 900, [1], 0]] }, (n) => n.toLowerCase());
    expect(p).toEqual({ id: 'x', fen: 'fen', moves: ['e2e4', 'e7e5'], rating: 900, themes: ['pin'], opening: 'kings_pawn_game' });
  });
});
