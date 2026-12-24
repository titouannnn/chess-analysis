import { signal } from '@angular/core';

export type Lang = 'en' | 'fr';

/** L'anglais est la langue du code ; le français vient d'un dictionnaire chargé à la demande. */
export const lang = signal<Lang>('en');
const dictionary = signal<Readonly<Record<string, string>>>({});

/** Change de langue une fois le dictionnaire prêt, pour ne jamais afficher un mélange des deux. */
export async function setLang(next: Lang): Promise<void> {
  if (next === 'fr') dictionary.set((await import('./fr')).FR);
  lang.set(next);
}

/** Traduit une phrase anglaise. `{nom}` est remplacé par la valeur de même nom. */
export function t(text: string, values?: Readonly<Record<string, string | number>>): string {
  const found = lang() === 'fr' ? (dictionary()[text] ?? text) : text;
  return values ? found.replace(/\{(\w+)\}/g, (all, name: string) => String(values[name] ?? all)) : found;
}

/** Enregistrement de libellés, traduits à la lecture. */
export function labels<K extends string>(source: Record<K, string>): Record<K, string> {
  const out = {} as Record<K, string>;
  for (const key of Object.keys(source) as K[]) Object.defineProperty(out, key, { enumerable: true, get: () => t(source[key]) });
  return out;
}

/** Choix d'une liste, dont le libellé suit la langue. */
export const option = <T>(value: T, text: string): { value: T; readonly label: string } => ({
  value,
  get label() {
    return t(text);
  },
});

export const locale = (): string => (lang() === 'fr' ? 'fr-FR' : 'en-US');

/** Nombre avec sa virgule ou son point. */
export const decimal = (n: number, digits = 1): string => (lang() === 'fr' ? n.toFixed(digits).replace('.', ',') : n.toFixed(digits));

/** 15 → « 15 h » ou « 3 pm » */
export function hour(h: number): string {
  if (lang() === 'fr') return `${h}\u00a0h`;
  return `${h % 12 || 12}\u00a0${h % 24 < 12 ? 'am' : 'pm'}`;
}

/** Janvier : 0. Abrégé : « Jan », « janv. » */
export const month = (index: number): string => t(MONTHS[index]);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Lundi : 0. */
export const weekday = (index: number): string => t(DAYS[index]);
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
