import { INITIAL_FEN } from '../chess/position';
import { OpeningClassifier } from '../chess/openings';
import { ChesscomGame, LichessGame, fromChesscom, fromLichess } from './adapters';
import { ImportError, fetchRetry, mapPool } from './http';
import { readLines } from './lichess';

const book = new OpeningClassifier({});
const cc = (o: Partial<ChesscomGame> = {}): ChesscomGame => ({
  url: 'https://www.chess.com/game/live/1', uuid: 'u1', pgn: '[Event "x"]\n\n1. e4 {[%clk 0:10:00]} 1... e5 {[%clk 0:10:00]} 1-0\n',
  time_control: '600', time_class: 'rapid', end_time: 1_700_000_000, rated: true, rules: 'chess', initial_setup: INITIAL_FEN,
  white: { username: 'Alice', rating: 1200, result: 'win' }, black: { username: 'Bob', rating: 1250, result: 'resigned' }, ...o,
});
const li = (o: Partial<LichessGame> = {}): LichessGame => ({
  id: 'abc', rated: true, variant: 'standard', speed: 'blitz', createdAt: 1, lastMoveAt: 2, status: 'mate', winner: 'black',
  players: { white: { user: { name: 'Alice', id: 'alice' }, rating: 1500 }, black: { user: { name: 'Bob', id: 'bob' }, rating: 1480 } },
  moves: 'e4 e5', clocks: [18003, 17990, 17000], clock: { initial: 180, increment: 2 }, ...o,
});

describe('Chess.com', () => {
  it('adopte le point de vue du joueur, sans tenir compte de la casse', () => {
    expect(fromChesscom(cc(), 'alice', 'p', book)).toMatchObject({ color: 'white', outcome: 'win', termination: 'resignation', opponent: 'Bob', moves: 'e4 e5', clocks: [600, 600] });
    expect(fromChesscom(cc(), 'BOB', 'p', book)).toMatchObject({ color: 'black', outcome: 'loss', termination: 'resignation', rating: 1250 });
  });

  it('reconnaît les nulles', () => {
    const draw = cc({ white: { username: 'Alice', rating: 1, result: 'repetition' }, black: { username: 'Bob', rating: 1, result: 'repetition' } });
    expect(fromChesscom(draw, 'bob', 'p', book)).toMatchObject({ outcome: 'draw', termination: 'repetition' });
  });

  it('écarte variantes, positions de départ modifiées et parties vides', () => {
    expect(fromChesscom(cc({ rules: 'chess960' }), 'alice', 'p', book)).toBeNull();
    expect(fromChesscom(cc({ initial_setup: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/1NBQKBNR w Kkq - 0 1' }), 'alice', 'p', book)).toBeNull();
    expect(fromChesscom(cc({ pgn: undefined }), 'alice', 'p', book)).toBeNull();
    expect(fromChesscom(cc(), 'carol', 'p', book)).toBeNull();
  });
});

describe('Lichess', () => {
  it('normalise la partie', () => {
    expect(fromLichess(li(), 'Bob', 'p', book)).toMatchObject({ color: 'black', outcome: 'win', termination: 'checkmate', timeControl: '180+2', clocks: [180, 179.9] });
  });

  it('traite une nulle, un pat et une chute contre matériel insuffisant comme des nulles', () => {
    for (const [status, termination] of [['draw', 'agreement'], ['stalemate', 'stalemate'], ['outoftime', 'insufficient']]) {
      expect(fromLichess(li({ status, winner: undefined }), 'alice', 'p', book)).toMatchObject({ outcome: 'draw', termination });
    }
  });

  it('nomme l’ordinateur et les anonymes', () => {
    const vs = (black: LichessGame['players']['black']) => fromLichess(li({ players: { white: li().players.white, black } }), 'alice', 'p', book)?.opponent;
    expect(vs({ aiLevel: 3 })).toBe('Stockfish level 3');
    expect(vs({})).toBe('Anonymous');
  });

  it('recompose les lignes coupées entre deux paquets', async () => {
    const chunks = ['{"a":1}\n{"a"', ':2}\n\n{"a":3}'].map((s) => new TextEncoder().encode(s));
    const body = new ReadableStream<Uint8Array>({ start: (c) => (chunks.forEach((x) => c.enqueue(x)), c.close()) });
    const out: string[] = [];
    for await (const l of readLines(new Response(body))) out.push(l);
    expect(out).toEqual(['{"a":1}', '{"a":2}', '{"a":3}']);
  });
});

describe('réseau', () => {
  const reply = (...statuses: number[]) => {
    const f = vi.fn(async () => new Response('{}', { status: statuses.length > 1 ? statuses.shift()! : statuses[0] }));
    vi.stubGlobal('fetch', f);
    return f;
  };
  afterEach(() => vi.unstubAllGlobals());

  it('réessaie après une limite de débit ou une panne', async () => {
    const f = reply(429, 503, 200);
    expect((await fetchRetry('x', {}, 3, 1)).ok).toBe(true);
    expect(f).toHaveBeenCalledTimes(3);
  });

  it('n’insiste pas pour un joueur introuvable', async () => {
    const f = reply(404);
    await expect(fetchRetry('x', {}, 3, 1)).rejects.toMatchObject({ code: 'not-found' } satisfies Partial<ImportError>);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('borne le parallélisme', async () => {
    let active = 0;
    let peak = 0;
    const seen: number[] = [];
    await mapPool([1, 2, 3, 4, 5, 6, 7], 3, async (n) => {
      peak = Math.max(peak, ++active);
      await new Promise((r) => setTimeout(r, 2));
      active--;
      seen.push(n);
    });
    expect(peak).toBe(3);
    expect(seen.sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
});
