import { Lang, lang, setLang } from './i18n';
import { Injectable, computed, effect, signal } from '@angular/core';
import { sanFr } from './chess/position';
import type { AnalysisLevel } from './engine/analysis.service';

export type Theme = 'system' | 'light' | 'dark';
export type Notation = Lang;
/** « geo » : jeu géométrique inspiré du Bauhaus. */
export type Pieces = 'classic' | 'geo';

interface Settings {
  lang: Lang;
  theme: Theme;
  notation: Notation;
  level: AnalysisLevel;
  pieces: Pieces;
}

const KEY = 'ca:settings';

export function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Stockage plein ou bloqué : l'application marche, sans mémoire d'une visite à l'autre.
  }
}

@Injectable({ providedIn: 'root' })
export class SettingsStore {
  private readonly state = signal<Settings>({ lang: 'en', theme: 'system', notation: 'en', level: 'standard', pieces: 'classic', ...readJson<Partial<Settings>>(KEY, {}) });

  readonly lang = computed(() => this.state().lang);
  readonly theme = computed(() => this.state().theme);
  readonly notation = computed(() => this.state().notation);
  readonly level = computed(() => this.state().level);
  readonly pieces = computed(() => this.state().pieces);
  private readonly systemDark = signal(matchMedia('(prefers-color-scheme: dark)').matches);
  readonly dark = computed(() => (this.theme() === 'system' ? this.systemDark() : this.theme() === 'dark'));

  constructor() {
    effect(() => {
      writeJson(KEY, this.state());
    });
    effect(() => {
      document.documentElement.lang = lang();
    });
    effect(() => document.documentElement.classList.toggle('dark', this.dark()));
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => this.systemDark.set(e.matches));
  }

  /** Change la langue du site, et la notation des coups avec elle. */
  async setLang(next: Lang): Promise<void> {
    await setLang(next);
    this.set({ lang: next, notation: next });
  }

  set(patch: Partial<Settings>): void {
    this.state.update((s) => ({ ...s, ...patch }));
  }

  /** Coup SAN dans la notation choisie. */
  san(move: string): string {
    return this.notation() === 'fr' ? sanFr(move) : move;
  }
}
