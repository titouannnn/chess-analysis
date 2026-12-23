import { extractMainline, parseHeaders } from './pgn';
import { OpeningClassifier, familyFr, openingFr, openingTag, positionKey } from './openings';
import { INITIAL_FEN, boardInfo, isPromotion, playSans, playUci, pvToSans, sanFr } from './position';
import { MoveTree, PgnError, moveNumber, readNotation } from './tree';

const PGN = `[Event "Live Chess"]
[White "alice"]
[Black "bob"]
[Result "1-0"]

1. e4 {[%clk 0:10:00]} 1... e5 {[%clk 0:09:53.4]} 2. Nf3 {[%clk 0:09:58.2]} 2... Nc6 {[%clk 1:09:51.2]} 3. Bc4! 1-0
`;

describe('PGN Chess.com', () => {
  it('extrait les coups et les pendules', () => {
    const { moves, clocks } = extractMainline(PGN);
    expect(moves).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']);
    expect(clocks).toEqual([600, 593.4, 598.2, 4191.2]);
  });

  it('lit les en-têtes', () => {
    expect(parseHeaders(PGN)['White']).toBe('alice');
  });
});

describe('ouvertures', () => {
  const at = (sans: string) => positionKey(playSans(sans.split(' ')).at(-1)!.fen);
  const book = new OpeningClassifier({
    [at('e4 e6')]: ['C00', 'French Defense'],
    [at('d4 e6')]: ['A40', 'Horwitz Defense'],
    [at('e4 e6 d4 d5')]: ['C00', 'French Defense: Normal Variation'],
  });

  it('retient la position connue la plus avancée', () => {
    expect(book.classify('e4 e6 d4 d5 Nc3'.split(' '))).toEqual({ eco: 'C00', name: 'French Defense: Normal Variation', plies: 4 });
  });

  it('reconnaît une transposition', () => {
    expect(book.classify('d4 e6 e4 d5'.split(' ')).name).toBe('French Defense: Normal Variation');
  });

  it('résiste à un coup illisible', () => {
    expect(book.classify(['zz9']).plies).toBe(0);
  });

  it('traduit les noms', () => {
    expect(openingFr('Sicilian Defense: Najdorf Variation')).toBe('Défense sicilienne\u00a0: variante Najdorf');
    expect(openingFr('French Defense: Exchange Variation')).toBe("Défense française\u00a0: variante d'échange");
    expect(familyFr('Italian Game: Evans Gambit')).toBe('Partie italienne');
    expect(openingFr('Englund Gambit')).toBe('Gambit Englund');
  });

  it('aligne les noms et les tags de puzzles', () => {
    expect(openingTag("King's Pawn Game: Leonardis Variation")).toBe('kings_pawn_game');
    expect(openingTag('Petrovs_Defense')).toBe(openingTag('Russian Game'));
    expect(openingTag('Grünfeld Defense')).toBe('grunfeld_defense');
  });
});

describe('position', () => {
  it('joue le roque écrit par le moteur ou par l’échiquier', () => {
    const fen = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 6 5';
    expect(playUci(fen, 'e1g1')?.san).toBe('O-O');
    expect(playUci(fen, 'e1h1')?.uci).toBe('e1g1');
    expect(playUci(fen, 'e1c1')).toBeNull();
  });

  it('refuse un coup illégal', () => {
    expect(playUci(INITIAL_FEN, 'e2e5')).toBeNull();
  });

  it('détecte promotions, mat et pat', () => {
    expect(isPromotion('8/P7/8/8/8/8/8/K1k5 w - - 0 1', 'a7', 'a8')).toBe(true);
    expect(isPromotion(INITIAL_FEN, 'e2', 'e4')).toBe(false);
    expect(boardInfo(playSans('f3 e5 g4 Qh4#'.split(' ')).at(-1)!.fen).over).toBe('black');
    expect(boardInfo('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').over).toBe('draw');
  });

  it('convertit les lignes du moteur et la notation', () => {
    expect(pvToSans(INITIAL_FEN, ['e2e4', 'e7e5', 'g1f3'])).toEqual(['e4', 'e5', 'Nf3']);
    expect(sanFr('Nxf3+')).toBe('Cxf3+');
    expect(sanFr('exd8=Q#')).toBe('exd8=D#');
    expect(sanFr('O-O')).toBe('O-O');
  });
});

describe('arbre de coups', () => {
  it('crée une variante, rejoint un coup existant, promeut et supprime', () => {
    const tree = MoveTree.fromSans(['e4', 'e5', 'Nf3']);
    const [e4, e5] = tree.mainline();
    expect(tree.play(e4, 'e7e5')).toBe(e5);
    const c5 = tree.play(e4, 'c7c5')!;
    expect(e4.children).toHaveLength(2);
    expect(tree.isMainline(c5)).toBe(false);
    tree.promote(c5);
    expect(tree.mainline().map((n) => n.san)).toEqual(['e4', 'c5']);
    tree.remove(c5);
    expect(tree.mainline().map((n) => n.san)).toEqual(['e4', 'e5', 'Nf3']);
  });

  it('relit ce qu’il exporte, variantes comprises', () => {
    const { tree, info } = readNotation('[White "A"]\n\n1. e4 e5 (1... c5 2. Nf3) 2. Nf3 Nc6 *');
    expect(info?.white).toBe('A');
    expect(tree.root.children[0].children.map((c) => c.san)).toEqual(['e5', 'c5']);
    const again = readNotation(tree.toPgn()).tree;
    expect(again.root.children[0].children[1].children[0].san).toBe('Nf3');
  });

  it('accepte un FEN et numérote depuis sa position', () => {
    const { tree } = readNotation('4k3/8/8/8/8/8/4P3/4K3 b - - 0 30');
    expect(tree.root.ply).toBe(59);
    const node = tree.play(tree.root, 'e8e7')!;
    expect(moveNumber(node.ply)).toBe('30…');
  });

  it('explique ce qui ne va pas', () => {
    expect(() => readNotation('')).toThrow(PgnError);
    expect(() => readNotation('bonjour')).toThrow(PgnError);
    expect(() => readNotation('1. e4 e5 2. Ke3')).toThrow(/Coup illisible/);
  });
});
