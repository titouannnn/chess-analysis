import { Evaluation, buildAnalysis, classify, formatEval, isEquivalent, moveAccuracy, phaseOf, winPercent } from './analysis';
import { parseInfo } from './uci-engine';

const cp = (v: number, best?: string): Evaluation => ({ cp: v, depth: 10, best });

describe('évaluation', () => {
  it('convertit en chances de gain', () => {
    expect(winPercent({ cp: 0 })).toBe(50);
    expect(winPercent({ cp: 300 })).toBeCloseTo(75.1, 0);
    expect(winPercent({ mate: -2 })).toBe(0);
    expect(winPercent({ over: 'white' })).toBe(100);
    expect(winPercent({ over: 'draw' })).toBe(50);
  });

  it('affiche le score à la française', () => {
    expect(formatEval({ cp: 134 })).toBe('+1,3');
    expect(formatEval({ cp: -40 })).toBe('−0,4');
    expect(formatEval({ cp: -2 })).toBe('0,0');
    expect(formatEval({ mate: -3 })).toBe('−M3');
    expect(formatEval({ over: 'black' })).toBe('0-1');
  });

  it('classe les coups', () => {
    expect(classify(30, true)).toBe('best');
    expect([1, 4, 8, 12, 30].map((l) => classify(l, false))).toEqual(['excellent', 'good', 'inaccuracy', 'mistake', 'blunder']);
    expect(moveAccuracy(0)).toBe(100);
    expect(moveAccuracy(80)).toBeLessThan(5);
  });

  it('impute la perte au bon camp, Blancs comme Noirs', () => {
    const a = buildAnalysis(['a', 'b', 'c'], ['m1', 'm2', 'm3'], [cp(20, 'm1'), cp(20, 'x'), cp(500, 'm3'), cp(500)], 0, 10);
    expect(a.reports.map((r) => r.class)).toEqual(['best', 'blunder', 'best']);
    expect(a.accuracy.white).toBe(100);
    expect(a.accuracy.black).toBeLessThan(40);
  });

  it('gère une position de départ avec trait aux Noirs', () => {
    const a = buildAnalysis(['a'], ['x'], [cp(0, 'm1'), cp(600)], 0, 10, 'black');
    expect(a.reports[0].class).toBe('blunder');
    expect(a.accuracy.black).toBeLessThan(50);
  });

  it('accepte un coup presque aussi bon que le meilleur', () => {
    expect(isEquivalent(cp(-100), cp(-80), 'black')).toBe(true);
    expect(isEquivalent(cp(-300), cp(0), 'black')).toBe(false);
  });

  it('ne sanctionne pas un mat trouvé', () => {
    const a = buildAnalysis(['a'], ['m1'], [{ mate: 1, depth: 9, best: 'm1' }, { over: 'white', depth: 0 }], 0, 9);
    expect(a.reports[0]).toMatchObject({ class: 'best', loss: 0 });
  });

  it('reconnaît les phases de jeu', () => {
    expect(phaseOf('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 4)).toBe('opening');
    expect(phaseOf('4k3/8/8/8/8/8/4P3/R3K3 w - - 0 40', 80)).toBe('endgame');
  });
});

describe('protocole UCI', () => {
  it('ramène le score au point de vue des Blancs', () => {
    const line = 'info depth 12 seldepth 18 multipv 2 score cp 35 nodes 1000 nps 5000 time 20 pv e7e5 g1f3';
    expect(parseInfo(line, 'black')).toMatchObject({ rank: 2, depth: 12, cp: -35, best: 'e7e5', pv: ['e7e5', 'g1f3'] });
    expect(parseInfo('info depth 5 score mate -2 nodes 1 pv h7h8', 'white')).toMatchObject({ rank: 1, mate: -2 });
  });

  it('ignore les lignes sans variante et les bornes', () => {
    expect(parseInfo('info string NNUE evaluation using nn', 'white')).toBeNull();
    expect(parseInfo('info depth 9 score cp 12 lowerbound nodes 1 pv e2e4', 'white')).toBeNull();
  });
});
