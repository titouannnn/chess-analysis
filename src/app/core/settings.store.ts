import { Injectable, computed, effect, signal } from '@angular/core';
import { sanFr } from './chess/position';
import type { AnalysisLevel } from './engine/analysis.service';

export type Theme = 'system' | 'light' | 'dark';
export type Notation = 'fr' | 'en';

interface Settings {
  theme: Theme;
  notation: Notation;
  level: AnalysisLevel;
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
  private readonly state = signal<Settings>({ theme: 'system', notation: 'fr', level: 'standard', ...readJson<Partial<Settings>>(KEY, {}) });

  readonly theme = computed(() => this.state().theme);
  readonly notation = computed(() => this.state().notation);
  readonly level = computed(() => this.state().level);

  constructor() {
    effect(() => {
      const s = this.state();
      writeJson(KEY, s);
      if (s.theme === 'system') delete document.documentElement.dataset['theme'];
      else document.documentElement.dataset['theme'] = s.theme;
    });
  }

  set(patch: Partial<Settings>): void {
    this.state.update((s) => ({ ...s, ...patch }));
  }

  /** Coup SAN dans la notation choisie. */
  san(move: string): string {
    return this.notation() === 'fr' ? sanFr(move) : move;
  }
}
