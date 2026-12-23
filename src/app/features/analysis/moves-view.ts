import type { MoveTree, TreeNode } from '../../core/chess/tree';

export interface MoveCell {
  node: TreeNode;
  /** Demi-coup de la ligne principale, pour retrouver son évaluation. */
  index: number;
}

export interface MoveRow {
  kind: 'row';
  key: string;
  number: number;
  white: MoveCell | null;
  black: MoveCell | null;
  /** Reprise après une variante : « 12… Cf6 ». */
  resumed: boolean;
}

export interface VariationToken {
  key: string;
  node: TreeNode | null;
  text: string;
}

export interface VariationRow {
  kind: 'variation';
  key: string;
  tokens: VariationToken[];
}

/** Met l'arbre à plat : lignes « 12. Cf3 Cf6 » entrecoupées des variantes. */
export function layoutMoves(tree: MoveTree, san: (s: string) => string): (MoveRow | VariationRow)[] {
  const out: (MoveRow | VariationRow)[] = [];
  let row: MoveRow | null = null;
  let index = 0;
  for (let parent = tree.root; parent.children.length; parent = parent.children[0]) {
    const node = parent.children[0];
    index++;
    const cell: MoveCell = { node, index };
    const number = Math.ceil(node.ply / 2);
    if (node.ply % 2 === 1) out.push((row = { kind: 'row', key: `r${node.id}`, number, white: cell, black: null, resumed: false }));
    else if (row) {
      row.black = cell;
      row = null;
    } else out.push({ kind: 'row', key: `r${node.id}`, number, white: null, black: cell, resumed: true });

    // Les autres enfants du même parent sont des alternatives au coup qui vient d'être joué.
    for (const alt of parent.children.slice(1)) {
      out.push({ kind: 'variation', key: `v${alt.id}`, tokens: variationTokens(alt, san) });
      row = null;
    }
  }
  return out;
}

function variationTokens(start: TreeNode, san: (s: string) => string): VariationToken[] {
  const tokens: VariationToken[] = [];
  const walk = (first: TreeNode) => {
    let needNumber = true;
    for (let node: TreeNode | undefined = first; node; node = node.children[0]) {
      const white = node.ply % 2 === 1;
      const prefix = white ? `${Math.ceil(node.ply / 2)}. ` : needNumber ? `${node.ply / 2}… ` : '';
      tokens.push({ key: `n${node.id}`, node, text: prefix + san(node.san) });
      needNumber = false;
      const siblings: TreeNode[] = node === first ? [] : node.parent!.children.slice(1);
      for (const alt of siblings) {
        tokens.push({ key: `o${alt.id}`, node: null, text: '(' });
        walk(alt);
        tokens.push({ key: `c${alt.id}`, node: null, text: ')' });
        needNumber = true;
      }
    }
  };
  walk(start);
  return tokens;
}
