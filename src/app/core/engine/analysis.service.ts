import { option } from '../i18n';
import { Injectable, computed, inject, signal } from '@angular/core';
import { INITIAL_FEN, boardInfo, normalizeUci, playSans } from '../chess/position';
import { storage } from '../data/db';
import type { Game } from '../models';
import { OpeningsService } from '../data/openings.service';
import { Evaluation, GameAnalysis, buildAnalysis } from './analysis';
import { EngineError, UciEngine } from './uci-engine';

export type AnalysisLevel = 'fast' | 'standard' | 'deep';

export const ANALYSIS_LEVELS: Record<AnalysisLevel, { value: AnalysisLevel; readonly label: string; depth: number; movetime: number }> = {
  fast: Object.assign(option('fast' as const, 'Quick'), { depth: 12, movetime: 1000 }),
  standard: Object.assign(option('standard' as const, 'Standard'), { depth: 15, movetime: 3000 }),
  deep: Object.assign(option('deep' as const, 'Deep'), { depth: 19, movetime: 12_000 }),
};

export const POOL_SIZE = Math.max(1, Math.min(4, (globalThis.navigator?.hardwareConcurrency ?? 4) - 1));

export interface BatchState {
  done: number;
  total: number;
  failed: number;
}

@Injectable({ providedIn: 'root' })
export class AnalysisService {
  private readonly openings = inject(OpeningsService);
  private engines: UciEngine[] = [];
  private idle: ReturnType<typeof setTimeout> | undefined;
  private turn: Promise<unknown> = Promise.resolve();

  /** Analyses enregistrées, par suite de coups. */
  private readonly cache = signal<ReadonlyMap<string, GameAnalysis>>(new Map());
  readonly analyses = this.cache.asReadonly();
  readonly batch = signal<BatchState | null>(null);
  readonly batchRunning = computed(() => this.batch() !== null);
  private batchAbort: AbortController | null = null;

  constructor() {
    storage
      .analyses()
      .then((all) => this.cache.update((m) => new Map([...all.map((a) => [a.key, a] as const), ...m])))
      .catch(() => undefined);
  }

  cached(moves: string): GameAnalysis | undefined {
    return this.cache().get(moves);
  }

  /** Analyse toutes les positions d'une partie, réparties entre plusieurs moteurs. */
  analyse(
    sans: readonly string[],
    options: { level?: AnalysisLevel; startFen?: string; signal?: AbortSignal; onProgress?: (ratio: number) => void } = {},
  ): Promise<GameAnalysis> {
    // Une analyse après l'autre : deux analyses simultanées se partageraient les mêmes moteurs.
    const run = this.turn.then(() => this.run(sans, options));
    this.turn = run.catch(() => undefined);
    return run;
  }

  async analyseMany(games: readonly Game[], level: AnalysisLevel): Promise<void> {
    if (this.batch()) return;
    const todo = games.filter((g) => !this.cached(g.moves));
    if (todo.length === 0) return;
    const abort = (this.batchAbort = new AbortController());
    this.batch.set({ done: 0, total: todo.length, failed: 0 });
    for (const g of todo) {
      if (abort.signal.aborted) break;
      try {
        await this.analyse(g.moves.split(' '), { level, signal: abort.signal });
        this.batch.update((b) => b && { ...b, done: b.done + 1 });
      } catch {
        if (!abort.signal.aborted) this.batch.update((b) => b && { ...b, done: b.done + 1, failed: b.failed + 1 });
      }
    }
    this.batch.set(null);
  }

  cancelBatch(): void {
    this.batchAbort?.abort();
  }

  private async run(
    sans: readonly string[],
    {
      level = 'standard',
      startFen = INITIAL_FEN,
      signal: abort,
      onProgress,
    }: { level?: AnalysisLevel; startFen?: string; signal?: AbortSignal; onProgress?: (ratio: number) => void },
  ): Promise<GameAnalysis> {
    abort?.throwIfAborted();
    const played = playSans(sans, startFen);
    const fens = [startFen, ...played.map((m) => m.fen)];
    const evals: Evaluation[] = new Array<Evaluation>(fens.length);
    const { depth, movetime } = ANALYSIS_LEVELS[level];

    const engines = this.acquire();
    const stop = () => engines.forEach((e) => e.stop());
    abort?.addEventListener('abort', stop);
    let next = 0;
    let done = 0;
    try {
      // Chaque moteur prend des blocs de positions voisines : sa table de hachage reste utile.
      const block = 6;
      await Promise.all(
        engines.map(async (engine) => {
          while (next < fens.length) {
            const from = next;
            next += block;
            for (let i = from; i < Math.min(from + block, fens.length); i++) {
              abort?.throwIfAborted();
              evals[i] = await evaluate(engine, fens[i], depth, movetime);
              abort?.throwIfAborted();
              onProgress?.(++done / fens.length);
            }
          }
        }),
      );
    } catch (e) {
      // Un moteur en échec est remplacé à la prochaine analyse.
      if (e instanceof EngineError) this.releaseAll();
      throw e;
    } finally {
      abort?.removeEventListener('abort', stop);
      this.scheduleRelease();
    }

    const clean = played.map((m) => m.san);
    const book = startFen === INITIAL_FEN ? (await this.openings.classifier()).classify(clean).plies : 0;
    const analysis = buildAnalysis(clean, played.map((m) => m.uci), evals, book, depth, boardInfo(startFen).turn);
    if (startFen === INITIAL_FEN) {
      this.cache.update((m) => new Map(m).set(analysis.key, analysis));
      storage.saveAnalysis(analysis).catch(() => undefined);
    }
    return analysis;
  }

  private acquire(): UciEngine[] {
    clearTimeout(this.idle);
    while (this.engines.length < POOL_SIZE) this.engines.push(new UciEngine());
    return this.engines;
  }

  /** Les moteurs inactifs sont fermés pour rendre la mémoire. */
  private scheduleRelease(): void {
    clearTimeout(this.idle);
    this.idle = setTimeout(() => this.releaseAll(), 60_000);
  }

  private releaseAll(): void {
    this.engines.forEach((e) => e.dispose());
    this.engines = [];
  }
}

async function evaluate(engine: UciEngine, fen: string, depth: number, movetime: number): Promise<Evaluation> {
  const { over } = boardInfo(fen);
  if (over) return { over, depth: 0 };
  const [line] = await engine.search(fen, { depth, movetime });
  if (!line) return { cp: 0, depth: 0 };
  const { rank: _rank, pv, best, ...score } = line;
  return { ...score, best: best && normalizeUci(fen, best), pv: pv?.slice(0, 6) };
}
