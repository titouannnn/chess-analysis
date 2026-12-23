import type { Game, TimeClass } from '../core/models';

const DATE = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
const DATE_LONG = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const NUMBER = new Intl.NumberFormat('fr-FR');

export const formatDate = (ms: number): string => DATE.format(ms);
export const formatDateLong = (ms: number): string => DATE_LONG.format(ms);
export const formatNumber = (n: number): string => NUMBER.format(n);
export const formatPercent = (n: number): string => `${Math.round(n)}\u202f%`;
export function signed(n: number): string {
  const v = Math.round(n);
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${NUMBER.format(Math.abs(v))}`;
}
export const plural = (n: number, word: string, many = `${word}s`): string => `${NUMBER.format(n)} ${n > 1 ? many : word}`;

/** « 600 » → « 10 min », « 180+2 » → « 3+2 », « 1/86400 » → « 1 jour » */
export function formatTimeControl(tc: string): string {
  const daily = /^1\/(\d+)$/.exec(tc);
  if (daily) return plural(Math.round(+daily[1] / 86400), 'jour');
  const [base, inc] = tc.split('+').map(Number);
  if (!Number.isFinite(base)) return '';
  const min = base / 60;
  const text = min === 0.5 ? '½' : min === 0.25 ? '¼' : Number.isInteger(min) ? String(min) : min.toFixed(1).replace('.', ',');
  return inc ? `${text}+${inc}` : `${text} min`;
}

export function formatClock(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const mm = h ? String(m).padStart(2, '0') : String(m);
  return `${h ? `${h}:` : ''}${mm}:${String(s).padStart(2, '0')}`;
}

export const moveCount = (g: Game): number => {
  let plies = 1;
  for (const c of g.moves) if (c === ' ') plies++;
  return Math.ceil(plies / 2);
};

export type { TimeClass };
