/** Lecture rapide des PGN de Chess.com (une seule ligne de coups, sans variantes). */

const HEADER = /\[(\w+)\s+"((?:[^"\\]|\\.)*)"\]/g;
const CLOCK = /\[%clk\s+(\d+):(\d+):([\d.]+)\]/g;

export function parseHeaders(pgn: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of pgn.matchAll(HEADER)) out[m[1]] = m[2];
  return out;
}

export function extractMainline(pgn: string): { moves: string[]; clocks: number[] } {
  // Le texte des coups commence après le dernier en-tête.
  const start = pgn.lastIndexOf(']\n\n');
  const body = start >= 0 ? pgn.slice(start + 3) : pgn;
  const clocks: number[] = [];
  for (const m of body.matchAll(CLOCK)) clocks.push(+m[1] * 3600 + +m[2] * 60 + parseFloat(m[3]));
  const moves = body
    .replace(/\{[^}]*\}/g, ' ')
    .split(/\s+/)
    .map((t) => t.replace(/^\d+\.+/, '').replace(/[!?]+$/, ''))
    .filter((t) => t && !/^(1-0|0-1|1\/2-1\/2|\*|\$\d+)$/.test(t));
  return { moves, clocks };
}
