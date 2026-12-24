import { t } from '../i18n';
import type { Color } from '../models';
import type { Evaluation } from './analysis';

export interface Line extends Evaluation {
  /** Rang de la variante, à partir de 1. */
  rank: number;
}

export interface SearchLimits {
  depth: number;
  movetime?: number;
}

const ENGINE_URL = 'engine/stockfish-19-lite-single.js';

export class EngineError extends Error {}

/** Lit une ligne « info » et ramène le score au point de vue des Blancs. */
export function parseInfo(line: string, turn: Color): Line | null {
  // Les bornes « lowerbound / upperbound » sont provisoires.
  const m = /\bdepth (\d+)\b.*?(?:\bmultipv (\d+)\b.*?)?\bscore (cp|mate) (-?\d+)(?! (?:lower|upper)bound).*?\bpv (.+)$/.exec(line);
  if (!m || / (?:lower|upper)bound /.test(line)) return null;
  const value = +m[4] * (turn === 'white' ? 1 : -1);
  const pv = m[5].trim().split(' ');
  return { rank: m[2] ? +m[2] : 1, depth: +m[1], [m[3]]: value, best: pv[0], pv } as Line;
}

/**
 * Pilote un Stockfish dans un worker. Une seule recherche à la fois :
 * une nouvelle demande interrompt proprement la précédente.
 */
export class UciEngine {
  private readonly worker: Worker;
  private readonly ready: Promise<void>;
  private onLine: ((line: string) => void) | null = null;
  private current: Promise<void> = Promise.resolve();
  private searching = false;
  /** Change à chaque arrêt : une recherche encore en file d'attente est alors abandonnée. */
  private generation = 0;
  private multipv = 1;
  private dead: ((e: Error) => void) | null = null;

  constructor() {
    this.worker = new Worker(new URL(ENGINE_URL, document.baseURI));
    this.worker.onmessage = (e: MessageEvent) => {
      if (typeof e.data === 'string') this.onLine?.(e.data);
    };
    this.ready = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new EngineError(t('The engine is not responding.'))), 30_000);
      this.worker.onerror = () => {
        const err = new EngineError(t('The analysis engine could not start.'));
        clearTimeout(timer);
        reject(err);
        this.dead?.(err);
      };
      this.onLine = (l) => {
        if (l === 'uciok') this.send('setoption name Hash value 32\nisready');
        else if (l === 'readyok') {
          clearTimeout(timer);
          resolve();
        }
      };
    });
    // L'échec est relayé à chaque recherche ; ceci évite un rejet non géré.
    this.ready.catch(() => undefined);
    this.send('uci');
  }

  /** Lance une recherche ; `onUpdate` reçoit les lignes au fil de la profondeur. Rend [] si elle est supplantée avant d'avoir commencé. */
  search(fen: string, limits: SearchLimits, multipv = 1, onUpdate?: (lines: Line[]) => void): Promise<Line[]> {
    this.stop();
    const generation = this.generation;
    const run = this.current.then(async () => {
      await this.ready;
      if (generation !== this.generation) return [];
      return this.go(fen, limits, multipv, onUpdate);
    });
    this.current = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  stop(): void {
    this.generation++;
    if (this.searching) this.send('stop');
  }

  dispose(): void {
    this.dead?.(new EngineError(t('Engine stopped.')));
    this.worker.terminate();
  }

  private go(fen: string, limits: SearchLimits, multipv: number, onUpdate?: (lines: Line[]) => void): Promise<Line[]> {
    const turn: Color = fen.split(' ')[1] === 'b' ? 'black' : 'white';
    const lines: Line[] = [];
    return new Promise((resolve, reject) => {
      this.dead = reject;
      this.onLine = (l) => {
        if (l.startsWith('info ')) {
          const info = parseInfo(l, turn);
          if (!info) return;
          lines[info.rank - 1] = info;
          onUpdate?.(lines.filter(Boolean));
        } else if (l.startsWith('bestmove')) {
          this.searching = false;
          this.dead = null;
          this.onLine = null;
          resolve(lines.filter(Boolean));
        }
      };
      if (multipv !== this.multipv) {
        this.multipv = multipv;
        this.send(`setoption name MultiPV value ${multipv}`);
      }
      this.searching = true;
      this.send(`position fen ${fen}`);
      this.send(`go depth ${limits.depth}${limits.movetime ? ` movetime ${limits.movetime}` : ''}`);
    });
  }

  private send(cmd: string): void {
    for (const c of cmd.split('\n')) this.worker.postMessage(c);
  }
}
