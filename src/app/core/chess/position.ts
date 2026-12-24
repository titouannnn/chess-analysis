import { option } from '../i18n';
import { Chess } from 'chessops/chess';
import { chessgroundDests } from 'chessops/compat';
import { INITIAL_FEN, makeFen, parseFen } from 'chessops/fen';
import { makeSan, makeSanAndPlay, parseSan } from 'chessops/san';
import type { NormalMove, Role } from 'chessops/types';
import { makeUci, parseSquare, parseUci } from 'chessops/util';
import type { Color } from '../models';

export { INITIAL_FEN };

export type Dests = Map<string, string[]>;

export interface PlayedMove {
  san: string;
  uci: string;
  fen: string;
}

export function positionFrom(fen: string): Chess | null {
  const setup = parseFen(fen.trim());
  if (setup.isErr) return null;
  const pos = Chess.fromSetup(setup.value);
  return pos.isOk ? pos.value : null;
}

export const fenOf = (pos: Chess): string => makeFen(pos.toSetup());

export interface BoardInfo {
  turn: Color;
  check: boolean;
  dests: Dests;
  /** Résultat si la partie est finie dans cette position. */
  over: Color | 'draw' | null;
}

export function boardInfo(fen: string): BoardInfo {
  const pos = positionFrom(fen);
  if (!pos) return { turn: 'white', check: false, dests: new Map(), over: null };
  const outcome = pos.outcome();
  return {
    turn: pos.turn,
    check: pos.isCheck(),
    dests: chessgroundDests(pos) as Dests,
    over: outcome ? (outcome.winner ?? 'draw') : null,
  };
}

/** Normalise le roque : le moteur écrit e1g1, chessops e1h1. */
export function normalizeUci(fen: string, uci: string): string {
  const pos = positionFrom(fen);
  const move = parseUci(uci);
  if (!pos || !move) return uci;
  const san = makeSan(pos, move);
  const parsed = parseSan(pos, san);
  return parsed ? standardUci(pos, parsed as NormalMove) : uci;
}

function standardUci(pos: Chess, move: NormalMove): string {
  const piece = pos.board.get(move.from);
  const target = pos.board.get(move.to);
  if (piece?.role === 'king' && target?.color === piece.color) {
    const rank = move.from >> 3;
    return makeUci({ from: move.from, to: rank * 8 + (move.to > move.from ? 6 : 2) });
  }
  return makeUci(move);
}

export function playUci(fen: string, uci: string): PlayedMove | null {
  const pos = positionFrom(fen);
  const move = parseUci(uci);
  if (!pos || !move || !pos.isLegal(normalizeCastle(pos, move as NormalMove))) return null;
  const legal = normalizeCastle(pos, move as NormalMove);
  const std = standardUci(pos, legal);
  const san = makeSanAndPlay(pos, legal);
  return { san, uci: std, fen: fenOf(pos) };
}

/** e1g1 → e1h1, forme interne de chessops. */
function normalizeCastle(pos: Chess, move: NormalMove): NormalMove {
  const piece = pos.board.get(move.from);
  if (piece?.role !== 'king' || Math.abs(move.to - move.from) !== 2) return move;
  const rook = pos.castles.rook[piece.color][move.to > move.from ? 'h' : 'a'];
  return rook === undefined ? move : { from: move.from, to: rook };
}

/** Rejoue une ligne SAN ; s'arrête au premier coup illisible. */
export function playSans(sans: readonly string[], startFen = INITIAL_FEN): PlayedMove[] {
  const pos = positionFrom(startFen);
  if (!pos) return [];
  const out: PlayedMove[] = [];
  for (const san of sans) {
    const move = parseSan(pos, san);
    if (!move) break;
    const uci = standardUci(pos, move as NormalMove);
    out.push({ san: makeSanAndPlay(pos, move), uci, fen: fenOf(pos) });
  }
  return out;
}

/** Ligne UCI du moteur → coups SAN, pour l'affichage. */
export function pvToSans(fen: string, pv: readonly string[], max = 8): string[] {
  const sans: string[] = [];
  let current = fen;
  for (const uci of pv.slice(0, max)) {
    const played = playUci(current, uci);
    if (!played) break;
    sans.push(played.san);
    current = played.fen;
  }
  return sans;
}

/** Un pion qui arrive au bout : il faut demander la pièce. */
export function isPromotion(fen: string, from: string, to: string): boolean {
  if (!/[18]$/.test(to)) return false;
  const pos = positionFrom(fen);
  const square = parseSquare(from);
  return square !== undefined && pos?.board.get(square)?.role === 'pawn';
}

export const PROMOTIONS: readonly { role: Role; value: string; readonly label: string }[] = [
  Object.assign(option('q', 'Queen'), { role: 'queen' as const }),
  Object.assign(option('n', 'Knight'), { role: 'knight' as const }),
  Object.assign(option('r', 'Rook'), { role: 'rook' as const }),
  Object.assign(option('b', 'Bishop'), { role: 'bishop' as const }),
];

const SAN_FR: Record<string, string> = { K: 'R', Q: 'D', R: 'T', B: 'F', N: 'C' };
/** Notation française : Cf3, Dxd5, e8=D. */
export const sanFr = (san: string): string => san.replace(/[KQRBN]/g, (c) => SAN_FR[c]);
