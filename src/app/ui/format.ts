import { decimal, lang, locale, t } from '../core/i18n';
import type { Game, TimeClass } from '../core/models';

/** Un formateur par langue, créé une seule fois : en construire un coûte cher. */
function perLocale<F>(create: (locale: string) => F): () => F {
  const cache = new Map<string, F>();
  return () => {
    const key = locale();
    let f = cache.get(key);
    if (!f) cache.set(key, (f = create(key)));
    return f;
  };
}

const date = perLocale((l) => new Intl.DateTimeFormat(l, { day: 'numeric', month: 'short', year: 'numeric' }));
const dateLong = perLocale((l) => new Intl.DateTimeFormat(l, { day: 'numeric', month: 'long', year: 'numeric' }));
const day = perLocale((l) => new Intl.DateTimeFormat(l, { day: 'numeric', month: 'short' }));
const number = perLocale((l) => new Intl.NumberFormat(l));

export const formatDate = (ms: number): string => date().format(ms);
export const formatDateLong = (ms: number): string => dateLong().format(ms);
export const formatDay = (d: number | Date): string => day().format(d);
export const formatNumber = (n: number): string => number().format(n);
export const formatPercent = (n: number): string => (lang() === 'fr' ? `${Math.round(n)}\u202f%` : `${Math.round(n)}%`);
export function signed(n: number): string {
  const v = Math.round(n);
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${formatNumber(Math.abs(v))}`;
}
/** « 3 games », « 3 parties ». Le mot anglais sert de clé ; zéro est au singulier en français seulement. */
export const plural = (n: number, word: string, many = `${word}s`): string =>
  `${formatNumber(n)} ${t(n === 1 || (n === 0 && lang() === 'fr') ? word : many)}`;

/** « 600 » → « 10 min », « 180+2 » → « 3+2 », « 1/86400 » → « 1 day » */
export function formatTimeControl(tc: string): string {
  const daily = /^1\/(\d+)$/.exec(tc);
  if (daily) return plural(Math.round(+daily[1] / 86400), 'day');
  const [base, inc] = tc.split('+').map(Number);
  if (!Number.isFinite(base)) return '';
  const min = base / 60;
  const text = min === 0.5 ? '½' : min === 0.25 ? '¼' : Number.isInteger(min) ? String(min) : decimal(min);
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
