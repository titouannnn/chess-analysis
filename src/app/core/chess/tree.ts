import { t } from '../i18n';
import { Node, PgnNodeData, defaultGame, makePgn, parsePgn, startingPosition, ChildNode } from 'chessops/pgn';
import { makeSanAndPlay, parseSan } from 'chessops/san';
import type { Color } from '../models';
import { INITIAL_FEN, fenOf, playUci, playSans, positionFrom } from './position';

export interface TreeNode {
  id: number;
  parent: TreeNode | null;
  /** Le premier enfant prolonge la ligne ; les suivants sont des variantes. */
  children: TreeNode[];
  ply: number;
  san: string;
  uci: string;
  fen: string;
}

export interface PgnInfo {
  white: string;
  black: string;
  result: string;
  headers: Map<string, string>;
}

/** Arbre de coups avec variantes. */
export class MoveTree {
  root: TreeNode;
  private nextId = 1;

  constructor(readonly startFen = INITIAL_FEN) {
    const parts = startFen.split(' ');
    const ply = (Math.max(1, +(parts[5] ?? 1)) - 1) * 2 + (parts[1] === 'b' ? 1 : 0);
    this.root = { id: 0, parent: null, children: [], ply, san: '', uci: '', fen: startFen };
  }

  static fromSans(sans: readonly string[], startFen = INITIAL_FEN): MoveTree {
    const tree = new MoveTree(startFen);
    let node = tree.root;
    for (const m of playSans(sans, startFen)) node = tree.append(node, m.san, m.uci, m.fen);
    return tree;
  }

  /** Ajoute un coup, ou rejoint la branche si ce coup existe déjà. */
  play(from: TreeNode, uci: string): TreeNode | null {
    const played = playUci(from.fen, uci);
    if (!played) return null;
    return from.children.find((c) => c.uci === played.uci) ?? this.append(from, played.san, played.uci, played.fen);
  }

  mainline(): TreeNode[] {
    const out: TreeNode[] = [];
    for (let n = this.root.children[0]; n; n = n.children[0]) out.push(n);
    return out;
  }

  isMainline(node: TreeNode): boolean {
    for (let n = node; n.parent; n = n.parent) if (n.parent.children[0] !== n) return false;
    return true;
  }

  remove(node: TreeNode): void {
    if (node.parent) node.parent.children = node.parent.children.filter((c) => c !== node);
  }

  promote(node: TreeNode): void {
    let n = node;
    while (n.parent && n.parent.children[0] === n) n = n.parent;
    if (n.parent) n.parent.children = [n, ...n.parent.children.filter((c) => c !== n)];
  }

  append(parent: TreeNode, san: string, uci: string, fen: string): TreeNode {
    const node: TreeNode = { id: this.nextId++, parent, children: [], ply: parent.ply + 1, san, uci, fen };
    parent.children.push(node);
    return node;
  }

  toPgn(headers: Record<string, string> = {}): string {
    const game = defaultGame<PgnNodeData>();
    for (const [k, v] of Object.entries(headers)) game.headers.set(k, v);
    if (this.startFen !== INITIAL_FEN) {
      game.headers.set('SetUp', '1');
      game.headers.set('FEN', this.startFen);
    }
    const copy = (src: TreeNode, dst: Node<PgnNodeData>) => {
      for (const c of src.children) {
        const child = new ChildNode<PgnNodeData>({ san: c.san });
        dst.children.push(child);
        copy(c, child);
      }
    };
    copy(this.root, game.moves);
    return makePgn(game);
  }
}

export class PgnError extends Error {}

/** Lit un PGN (variantes comprises) ou une simple position FEN. */
export function readNotation(text: string): { tree: MoveTree; info: PgnInfo | null } {
  const input = text.trim();
  if (!input) throw new PgnError(t('Paste a PGN or a FEN position.'));
  if (/^[1-8pnbrqkPNBRQK]+(\/[1-8pnbrqkPNBRQK]+){7}(\s|$)/.test(input)) {
    const pos = positionFrom(input);
    if (!pos) throw new PgnError(t('This FEN position is not valid.'));
    return { tree: new MoveTree(fenOf(pos)), info: null };
  }

  const game = parsePgn(input)[0];
  const start = game && startingPosition(game.headers);
  if (!game || !start || start.isErr) throw new PgnError(t('The starting position of this PGN cannot be read.'));
  const variant = game.headers.get('Variant');
  if (variant && !/^(standard|chess|from position)$/i.test(variant)) {
    throw new PgnError(t('Only standard chess is supported.'));
  }
  const tree = new MoveTree(fenOf(start.value as never));
  let failure: string | null = null;
  const walk = (src: Node<PgnNodeData>, dst: TreeNode, isMain: boolean) => {
    src.children.forEach((child, i) => {
      const pos = positionFrom(dst.fen)!;
      const move = parseSan(pos, child.data.san);
      if (!move) {
        if (isMain && i === 0) failure ??= t('Unreadable move: “{san}” (move {n}).', { san: child.data.san, n: Math.floor(dst.ply / 2) + 1 });
        return;
      }
      const san = makeSanAndPlay(pos, move);
      const uci = playUciOf(dst.fen, san);
      walk(child, tree.append(dst, san, uci, fenOf(pos)), isMain && i === 0);
    });
  };
  walk(game.moves, tree.root, true);
  if (failure) throw new PgnError(failure);
  if (tree.root.children.length === 0) throw new PgnError(t('No moves found. Check that this really is a PGN.'));
  const h = game.headers;
  const clean = (v: string | undefined, fallback: string) => (v && v !== '?' ? v : fallback);
  return {
    tree,
    info: { white: clean(h.get('White'), t('White')), black: clean(h.get('Black'), t('Black')), result: h.get('Result') ?? '*', headers: h },
  };
}

const playUciOf = (fen: string, san: string): string => playSans([san], fen)[0].uci;

export const colorOfPly = (ply: number): Color => (ply % 2 === 1 ? 'white' : 'black');
/** « 12. » ou « 12… » pour le demi-coup donné. */
export const moveNumber = (ply: number): string => `${Math.ceil(ply / 2)}${ply % 2 === 1 ? '.' : '…'}`;
