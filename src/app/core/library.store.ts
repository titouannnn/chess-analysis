import { option, t } from './i18n';
import { Injectable, computed, inject, signal } from '@angular/core';
import { importChesscom } from './data/chesscom';
import { storage } from './data/db';
import { ImportError, isAbort } from './data/http';
import { importLichess } from './data/lichess';
import { OpeningsService } from './data/openings.service';
import { Color, Game, Platform, Profile, TimeClass, profileKey } from './models';
import { readJson, writeJson } from './settings.store';
import { sessions } from './stats/facts';
import { fillGaps, mainTimeClass } from './stats/stats';

export type Period = '30d' | '90d' | '1y' | 'all';

export const PERIODS: readonly { value: Period; label: string; days: number }[] = [
  Object.assign(option('30d' as const, '30 days'), { days: 30 }),
  Object.assign(option('90d' as const, '3 months'), { days: 90 }),
  Object.assign(option('1y' as const, '1 year'), { days: 365 }),
  Object.assign(option('all' as const, 'All time'), { days: Infinity }),
];

export interface Filters {
  period: Period;
  timeClass: TimeClass | 'all';
  color: Color | 'all';
}

const NO_FILTERS: Filters = { period: 'all', timeClass: 'all', color: 'all' };

export interface SyncState {
  /** null : progression inconnue. */
  progress: number | null;
  received: number;
}

const LAST_PROFILE = 'ca:profile';
const DAY = 86_400_000;
/** Au-delà, on resynchronise à l'ouverture. */
const STALE_AFTER = 10 * 60_000;

export const DEMO_KEY = 'demo';

@Injectable({ providedIn: 'root' })
export class LibraryStore {
  private readonly openings = inject(OpeningsService);

  readonly profile = signal<Profile | null>(null);
  readonly profiles = signal<Profile[]>([]);
  readonly sync = signal<SyncState | null>(null);
  readonly error = signal<ImportError | null>(null);
  /** Toutes les parties, de la plus récente à la plus ancienne. */
  readonly games = signal<readonly Game[]>([]);
  readonly filters = signal<Filters>(NO_FILTERS);
  readonly isDemo = computed(() => this.profile()?.key === DEMO_KEY);

  readonly filtered = computed(() => {
    const { period, timeClass, color } = this.filters();
    const since = Date.now() - PERIODS.find((p) => p.value === period)!.days * DAY;
    return this.games().filter(
      (g) => g.date >= since && (timeClass === 'all' || g.timeClass === timeClass) && (color === 'all' || g.color === color),
    );
  });
  /** Rang de chaque partie dans sa séance de jeu, toutes cadences confondues. */
  readonly sessions = computed(() => sessions(this.games()));
  readonly mainTimeClass = computed(() => mainTimeClass(this.games()));
  readonly timeClasses = computed(() => new Set(this.games().map((g) => g.timeClass)));
  readonly hasFilters = computed(() => Object.values(this.filters()).some((v) => v !== 'all'));

  private abort: AbortController | null = null;
  private restoring: Promise<void> | null = null;
  private opened = false;

  /** Rouvre le dernier profil consulté. Sans effet après le premier appel. */
  restore(): Promise<void> {
    this.restoring ??= (async () => {
      try {
        this.profiles.set(await storage.profiles());
      } catch {
        // Navigation privée sans IndexedDB : les parties restent en mémoire.
      }
      const last = readJson<string | null>(LAST_PROFILE, null);
      const profile = this.profiles().find((p) => p.key === last);
      // Le joueur choisi entre-temps l'emporte.
      if (this.opened) return;
      if (last === DEMO_KEY) await this.openDemo();
      else if (profile) await this.open(profile.platform, profile.username);
    })();
    return this.restoring;
  }

  /**
   * Ouvre un joueur : parties locales d'abord, puis synchronisation en arrière-plan.
   * La promesse aboutit dès qu'il y a de quoi afficher, et échoue si le premier import échoue.
   */
  async open(platform: Platform, username: string): Promise<void> {
    this.opened = true;
    this.cancel();
    this.error.set(null);
    const key = profileKey(platform, username);
    const known = this.profiles().find((p) => p.key === key);
    if (known) {
      const games = await storage.games(key).catch(() => []);
      if (games.length) {
        this.activate(known, games);
        if (Date.now() - known.lastSync > STALE_AFTER) void this.synchronise(known).catch(() => undefined);
        return;
      }
    }
    const fresh: Profile = { key, platform, username: username.trim(), lastSync: 0, gameCount: 0, doneArchives: [] };
    await this.synchronise(fresh);
  }

  async openDemo(): Promise<void> {
    this.opened = true;
    this.cancel();
    this.error.set(null);
    const res = await fetch(new URL('data/demo.json', document.baseURI));
    if (!res.ok) throw new ImportError('server', t('The demo is unavailable.'));
    const games = (await res.json()) as Game[];
    // Dates décalées d'un nombre entier de semaines, pour que les périodes récentes soient remplies.
    const shift = Math.floor((Date.now() - games[0].date) / (7 * DAY)) * 7 * DAY;
    for (const g of games) g.date += shift;
    this.activate(
      { key: DEMO_KEY, platform: 'chess.com', username: 'Demo', lastSync: Date.now(), gameCount: games.length, doneArchives: [] },
      games,
    );
  }

  /** Relance la synchronisation du profil courant. */
  async refresh(): Promise<void> {
    const p = this.profile();
    if (p && !this.isDemo() && !this.sync()) await this.synchronise(p).catch(() => undefined);
  }

  cancel(): void {
    this.abort?.abort();
    this.abort = null;
    this.sync.set(null);
  }

  async remove(profile: Profile): Promise<void> {
    if (this.profile()?.key === profile.key) {
      this.cancel();
      this.profile.set(null);
      this.games.set([]);
      writeJson(LAST_PROFILE, null);
    }
    this.profiles.update((l) => l.filter((p) => p.key !== profile.key));
    await storage.removeProfile(profile.key);
  }

  setFilters(patch: Partial<Filters>): void {
    this.filters.update((f) => ({ ...f, ...patch }));
  }

  resetFilters(): void {
    this.filters.set(NO_FILTERS);
  }

  find(id: string): Game | undefined {
    return this.games().find((g) => g.id === id);
  }

  private activate(profile: Profile, games: readonly Game[]): void {
    if (this.profile()?.key !== profile.key) this.filters.set(NO_FILTERS);
    this.profile.set(profile);
    this.games.set(fillGaps([...games].sort((a, b) => b.date - a.date)));
    writeJson(LAST_PROFILE, profile.key);
  }

  /** Aboutit au premier lot de parties ; la suite de l'import continue en arrière-plan. */
  private synchronise(profile: Profile): Promise<void> {
    const abort = (this.abort = new AbortController());
    const current = () => this.abort === abort;
    this.sync.set({ progress: profile.lastSync ? null : 0, received: 0 });

    const byId = new Map<string, Game>(this.profile()?.key === profile.key ? this.games().map((g) => [g.id, g]) : []);
    let shown = byId.size > 0;
    let lastCommit = 0;

    return new Promise<void>((resolve, reject) => {
      const commit = (p: Profile) => {
        lastCommit = performance.now();
        this.activate({ ...p, gameCount: byId.size }, [...byId.values()]);
        shown = true;
        resolve();
      };

      const run = async (): Promise<void> => {
        const openings = await this.openings.classifier();
        const importer = profile.platform === 'chess.com' ? importChesscom : importLichess;
        const updated = await importer({
          profile,
          openings,
          signal: abort.signal,
          onBatch: async (games, progress) => {
            if (!current()) return;
            const fresh = games.filter((g) => !byId.has(g.id)).length;
            for (const g of games) byId.set(g.id, g);
            this.sync.update((s) => ({ progress, received: (s?.received ?? 0) + fresh }));
            await storage.saveGames(games).catch(() => undefined);
            // Recalculer toutes les statistiques à chaque lot figerait l'interface.
            if (current() && byId.size && performance.now() - lastCommit > 1200) commit(profile);
          },
        });
        if (!current()) return;
        if (byId.size === 0) throw new ImportError('empty', t('No standard chess games found for this player.'));
        const saved: Profile = { ...updated, lastSync: Date.now(), gameCount: byId.size };
        commit(saved);
        this.profiles.update((l) => [saved, ...l.filter((p) => p.key !== saved.key)]);
        await storage.saveProfile(saved).catch(() => undefined);
      };

      run()
        .catch((e: unknown) => {
          if (isAbort(e) || !current()) return reject(e);
          const err = e instanceof ImportError ? e : new ImportError('server', t('The import failed. Try again in a moment.'));
          if (!(e instanceof ImportError)) console.error(e);
          this.error.set(err);
          // Import interrompu en route : ce qui est arrivé reste consultable et sera complété la prochaine fois.
          if (shown && !this.profiles().some((p) => p.key === profile.key)) {
            const partial = { ...profile, gameCount: byId.size };
            this.profiles.update((l) => [partial, ...l]);
            storage.saveProfile(partial).catch(() => undefined);
          }
          reject(err);
        })
        .finally(() => {
          if (current()) this.sync.set(null);
        });
    });
  }
}
