import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { boardInfo } from '../../core/chess/position';
import { Line, UciEngine } from '../../core/engine/uci-engine';

export const LIVE_LINES = 3;

/** Moteur qui suit la position affichée. Une instance par page d'analyse. */
@Injectable()
export class LiveEngine {
  readonly lines = signal<readonly Line[]>([]);
  readonly fen = signal<string | null>(null);
  readonly failed = signal(false);
  private engine: UciEngine | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.close());
  }

  /** Attend une courte pause : inutile de chercher quand on fait défiler les coups. */
  follow(fen: string): void {
    clearTimeout(this.timer);
    this.engine?.stop();
    this.lines.set([]);
    this.fen.set(fen);
    if (boardInfo(fen).over) return;
    this.timer = setTimeout(() => void this.run(fen), 180);
  }

  pause(): void {
    clearTimeout(this.timer);
    this.engine?.stop();
    this.fen.set(null);
    this.lines.set([]);
  }

  /** Évalue une position une seule fois, sans l'afficher. */
  async evaluate(fen: string, depth: number): Promise<Line | null> {
    this.pause();
    const [line] = await this.get().search(fen, { depth, movetime: 2500 });
    return line ?? null;
  }

  close(): void {
    clearTimeout(this.timer);
    this.engine?.dispose();
    this.engine = null;
  }

  private get(): UciEngine {
    return (this.engine ??= new UciEngine());
  }

  private async run(fen: string): Promise<void> {
    let last = 0;
    const show = (lines: Line[]) => {
      if (this.fen() === fen) this.lines.set(lines);
    };
    try {
      const final = await this.get().search(fen, { depth: 24, movetime: 12_000 }, LIVE_LINES, (lines) => {
        // Les premières profondeurs défilent trop vite pour être lues.
        const now = performance.now();
        if (lines[0]?.depth >= 8 && now - last > 150) {
          last = now;
          show(lines);
        }
      });
      if (final.length) show(final);
      this.failed.set(false);
    } catch {
      if (this.fen() === fen && this.engine) {
        this.failed.set(true);
        this.close();
      }
    }
  }
}
