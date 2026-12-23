import { Injectable, computed, inject, signal } from '@angular/core';
import { openingTag } from '../chess/openings';
import { INITIAL_FEN, playSans } from '../chess/position';
import type { Evaluation } from '../engine/analysis';
import { AnalysisService } from '../engine/analysis.service';
import { LibraryStore } from '../library.store';
import type { Game } from '../models';
import { readJson, writeJson } from '../settings.store';
import { insights, openingStats } from '../stats/stats';
import { Puzzle, PuzzleFile, PuzzleProgress, decode, newProgress, record } from './puzzles';

const KEY = 'ca:puzzles';

/** Une erreur commise dans une partie analysée, à corriger. */
export interface OwnMistake {
  id: string;
  game: Game;
  /** Nombre de demi-coups avant l'erreur. */
  ply: number;
  best: string;
  evaluation: Evaluation;
}

@Injectable({ providedIn: 'root' })
export class PuzzlesService {
  private readonly library = inject(LibraryStore);
  private readonly analysis = inject(AnalysisService);
  private loading: Promise<void> | null = null;

  readonly puzzles = signal<readonly Puzzle[]>([]);
  readonly failed = signal(false);
  private readonly saved = signal<PuzzleProgress | null>(readJson<PuzzleProgress | null>(KEY, null));

  /** Au départ, le niveau est celui du joueur dans sa cadence principale. */
  readonly progress = computed<PuzzleProgress>(() => {
    const saved = this.saved();
    if (saved) return saved;
    const tc = this.library.mainTimeClass();
    return newProgress(this.library.games().find((g) => g.timeClass === tc && g.rating)?.rating ?? 1200);
  });

  /** Ouvertures à travailler : celles qui coûtent des points, sinon les plus jouées. */
  readonly suggested = computed(() => {
    const available = new Set(this.puzzles().map((p) => p.opening));
    const games = this.library.games();
    const weak = insights(games, (n) => n).filter((i) => i.tone === 'bad' && i.opening).map((i) => i.opening!.name);
    const played = openingStats(games).slice(0, 8).map((o) => o.name);
    const names = [...new Set([...weak, ...played])].filter((n) => available.has(openingTag(n)));
    return names.slice(0, 6).map((name) => ({ name, tag: openingTag(name), weak: weak.includes(name) }));
  });

  readonly mistakes = computed<OwnMistake[]>(() => {
    const analyses = this.analysis.analyses();
    const out: OwnMistake[] = [];
    for (const game of this.library.games()) {
      const a = analyses.get(game.moves);
      if (!a) continue;
      const first = game.color === 'white' ? 0 : 1;
      for (let i = first; i < a.reports.length; i += 2) {
        const { class: cls } = a.reports[i];
        const best = a.evals[i].best;
        if (best && (cls === 'mistake' || cls === 'blunder')) out.push({ id: `${game.id}@${i}`, game, ply: i, best, evaluation: a.evals[i] });
      }
    }
    return out;
  });

  load(): Promise<void> {
    this.loading ??= fetch(new URL('data/puzzles.json', document.baseURI))
      .then((r) => {
        if (!r.ok) throw new Error(`puzzles.json : ${r.status}`);
        return r.json() as Promise<PuzzleFile>;
      })
      .then((file) => {
        this.puzzles.set(decode(file, openingTag));
        this.failed.set(false);
      })
      .catch(() => {
        this.loading = null;
        this.failed.set(true);
      });
    return this.loading;
  }

  record(puzzle: Puzzle, success: boolean): number {
    const before = this.progress();
    const after = record(before, puzzle, success);
    this.saved.set(after);
    writeJson(KEY, after);
    return after.rating - before.rating;
  }

  fromMistake(m: OwnMistake): Puzzle {
    const before = playSans(m.game.moves.split(' ').slice(0, m.ply));
    const exercise = { id: m.id, rating: 0, themes: [], opening: null };
    const previous = before.at(-1);
    if (!previous) return { ...exercise, fen: INITIAL_FEN, moves: ['', m.best] };
    // On part un coup plus tôt pour montrer ce que l'adversaire vient de jouer.
    return { ...exercise, fen: before.at(-2)?.fen ?? INITIAL_FEN, moves: [previous.uci, m.best] };
  }
}
