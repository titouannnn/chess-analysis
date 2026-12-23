import { Component, DestroyRef, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HlmBadge } from '@spartan-ng/helm/badge';
import { HlmButton } from '@spartan-ng/helm/button';
import { openingFr } from '../../core/chess/openings';
import { boardInfo, playUci } from '../../core/chess/position';
import { isEquivalent } from '../../core/engine/analysis';
import { UciEngine } from '../../core/engine/uci-engine';
import { LibraryStore } from '../../core/library.store';
import { Color, opposite } from '../../core/models';
import { Difficulty, Puzzle, PuzzleQuery, THEME_LABELS, matches, pick } from '../../core/puzzles/puzzles';
import { OwnMistake, PuzzlesService } from '../../core/puzzles/puzzles.service';
import { SettingsStore } from '../../core/settings.store';
import { Arrow, Board } from '../../ui/board';
import { formatDate, plural, signed } from '../../ui/format';
import { Choice, PhraseSelect } from '../../ui/phrase-select';

type Mode = 'puzzles' | 'mistakes';
type Status = 'intro' | 'play' | 'checking' | 'wrong' | 'solved' | 'shown';

@Component({
  selector: 'ca-puzzles',
  imports: [RouterLink, HlmBadge, HlmButton, Board, PhraseSelect],
  templateUrl: './puzzles.html',
  styleUrl: './puzzles.css',
})
export class Puzzles {
  /** Clé d'ouverture venue du tableau de bord ou des ouvertures. */
  readonly ouverture = input<string>();
  /** ?mode=erreurs ouvre directement vos propres erreurs. */
  readonly startMode = input<string>(undefined, { alias: 'mode' });

  protected readonly service = inject(PuzzlesService);
  protected readonly library = inject(LibraryStore);
  protected readonly settings = inject(SettingsStore);
  private readonly board = viewChild(Board);

  protected readonly mode = signal<Mode>('puzzles');
  protected readonly theme = signal('');
  /** '' : toutes ; 'suggested' : celles du joueur ; sinon une clé d'ouverture. */
  protected readonly opening = signal('');
  protected readonly difficulty = signal<Difficulty>('normal');
  protected readonly difficulties: Choice<Difficulty>[] = [
    { value: 'easy', label: 'faciles' },
    { value: 'normal', label: 'à mon niveau' },
    { value: 'hard', label: 'difficiles' },
  ];

  private readonly query = computed<PuzzleQuery>(() => {
    const o = this.opening();
    return {
      theme: this.theme() || null,
      openings: !o ? null : o === 'suggested' ? this.service.suggested().map((s) => s.tag) : [o],
      difficulty: this.difficulty(),
    };
  });
  protected readonly available = computed(() => {
    const q = this.query();
    return this.service.puzzles().filter((p) => matches(p, q)).length;
  });
  protected readonly themes = computed(() => {
    const count = new Map<string, number>();
    for (const p of this.service.puzzles()) for (const t of p.themes) count.set(t, (count.get(t) ?? 0) + 1);
    return Object.entries(THEME_LABELS)
      .filter(([key]) => (count.get(key) ?? 0) > 0)
      .map(([key, label]) => ({ key, label, count: count.get(key)! }))
      .sort((a, b) => a.label.localeCompare(b.label, 'fr'));
  });
  protected readonly openings = computed(() => {
    const count = new Map<string, number>();
    for (const p of this.service.puzzles()) if (p.opening) count.set(p.opening, (count.get(p.opening) ?? 0) + 1);
    return [...count].map(([tag, n]) => ({ tag, label: labelOf(tag), count: n })).sort((a, b) => a.label.localeCompare(b.label, 'fr'));
  });
  protected readonly modes = computed<Choice<Mode>[]>(() => [
    { value: 'puzzles', label: 'des puzzles' },
    { value: 'mistakes', label: `mes propres erreurs (${this.service.mistakes().length})` },
  ]);
  protected readonly themeChoices = computed<Choice[]>(() => [{ value: '', label: 'tous les thèmes' }, ...this.themes().map((t) => ({ value: t.key, label: `${t.label} (${t.count})` }))]);
  protected readonly openingChoices = computed<Choice[]>(() => [
    { value: '', label: 'toutes les ouvertures' },
    ...(this.service.suggested().length ? [{ value: 'suggested', label: 'les ouvertures que je joue' }] : []),
    ...this.service.suggested().map((s) => ({ value: s.tag, label: openingFr(s.name), group: 'Dans vos parties' })),
    ...this.openings().filter((o) => !this.service.suggested().some((s) => s.tag === o.tag)).map((o) => ({ value: o.tag, label: `${o.label} (${o.count})`, group: 'Autres' })),
  ]);

  /* ---------- Exercice en cours ---------- */

  protected readonly puzzle = signal<Puzzle | null>(null);
  protected readonly source = signal<OwnMistake | null>(null);
  protected readonly status = signal<Status>('intro');
  protected readonly fen = signal('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  protected readonly last = signal<string | null>(null);
  protected readonly color = signal<Color>('white');
  protected readonly change = signal<number | null>(null);
  protected readonly hint = signal(false);
  /** Rang du prochain coup attendu. */
  private readonly step = signal(0);
  /** Un échec, un indice ou la solution : le classement est déjà joué. */
  private scored = false;
  private timers: ReturnType<typeof setTimeout>[] = [];
  private engine: UciEngine | null = null;
  private readonly doneMistakes = new Set<string>();

  protected readonly movable = computed<Color | null>(() => (this.status() === 'play' ? this.color() : null));
  protected readonly arrows = computed<Arrow[]>(() => {
    const next = this.puzzle()?.moves[this.step()];
    return this.hint() && this.status() === 'play' && next ? [{ uci: next, kind: 'hint' }] : [];
  });
  protected readonly themeTags = computed(() => (this.puzzle()?.themes ?? []).filter((t) => t in THEME_LABELS).map((t) => THEME_LABELS[t]));
  protected readonly openingName = computed(() => {
    const o = this.puzzle()?.opening;
    return o ? labelOf(o) : null;
  });
  protected readonly solvedMove = signal('');

  protected readonly signed = signed;
  protected readonly plural = plural;
  protected readonly date = formatDate;

  constructor() {
    void this.service.load();
    inject(DestroyRef).onDestroy(() => {
      this.clearTimers();
      this.engine?.dispose();
    });

    effect(() => {
      const o = this.ouverture();
      const mistakes = this.startMode() === 'erreurs';
      untracked(() => {
        if (o) this.opening.set(o);
        if (mistakes) this.mode.set('mistakes');
      });
    });

    // Nouveau puzzle au chargement et à chaque changement de réglage.
    effect(() => {
      const ready = this.service.puzzles().length > 0;
      const mode = this.mode();
      this.theme();
      this.opening();
      this.difficulty();
      if (ready || mode === 'mistakes') untracked(() => this.next());
    });
  }

  protected next(): void {
    this.clearTimers();
    this.change.set(null);
    this.hint.set(false);
    this.scored = false;
    if (this.mode() === 'mistakes') return this.nextMistake();
    this.source.set(null);
    const p = pick(this.service.puzzles(), this.query(), this.service.progress());
    if (p) this.start(p);
    else this.puzzle.set(null);
  }

  private nextMistake(): void {
    const all = this.service.mistakes();
    if (!all.length) return this.puzzle.set(null);
    let pool = all.filter((m) => !this.doneMistakes.has(m.id));
    if (!pool.length) {
      this.doneMistakes.clear();
      pool = all;
    }
    const m = pool[Math.floor(Math.random() * Math.min(pool.length, 20))];
    this.doneMistakes.add(m.id);
    this.source.set(m);
    this.start(this.service.fromMistake(m));
  }

  private start(p: Puzzle): void {
    this.puzzle.set(p);
    this.step.set(0);
    this.fen.set(p.fen);
    this.last.set(null);
    const [first] = p.moves;
    const turn = boardInfo(p.fen).turn;
    this.color.set(first ? opposite(turn) : turn);
    this.status.set('intro');
    this.later(550, () => {
      if (first) this.advance(first);
      else this.step.set(1);
      this.status.set('play');
    });
  }

  protected onPlay(uci: string): void {
    const p = this.puzzle();
    if (!p || this.status() !== 'play') return;
    const played = playUci(this.fen(), uci);
    if (!played) return this.board()?.reset();
    const expected = p.moves[this.step()];
    this.solvedMove.set(played.san);
    // Tout mat résout le puzzle, même s'il n'est pas celui prévu.
    if (played.uci === playUci(this.fen(), expected)?.uci || boardInfo(played.fen).over === this.color()) {
      this.hint.set(false);
      this.advance(played.uci);
      return this.reply(p, boardInfo(played.fen).over !== null);
    }
    const mistake = this.source();
    if (mistake) return void this.verify(mistake, played.fen, played.uci);
    this.fail(played.fen, played.uci);
  }

  private reply(p: Puzzle, over: boolean): void {
    if (over || this.step() >= p.moves.length) {
      this.score(true);
      this.status.set('solved');
      return;
    }
    this.status.set('intro');
    this.later(380, () => {
      this.advance(p.moves[this.step()]);
      this.status.set('play');
    });
  }

  /** Pour vos propres erreurs, un coup aussi bon que celui du moteur est accepté. */
  private async verify(m: OwnMistake, fen: string, uci: string): Promise<void> {
    const p = this.puzzle();
    const before = this.fen();
    this.show(fen, uci);
    this.status.set('checking');
    this.engine ??= new UciEngine();
    const line = await this.engine.search(fen, { depth: 14, movetime: 2500 }).then(
      (l) => l[0] ?? null,
      () => null,
    );
    if (this.puzzle() !== p || this.status() !== 'checking') return;
    if (line && isEquivalent(m.evaluation, line, this.color())) return this.status.set('solved');
    this.status.set('wrong');
    this.later(900, () => this.retryFrom(before, p!.moves[0]));
  }

  private fail(fen: string, uci: string): void {
    const before = this.fen();
    const last = this.last();
    this.score(false);
    this.show(fen, uci);
    this.status.set('wrong');
    this.later(900, () => this.retryFrom(before, last));
  }

  private retryFrom(fen: string, last: string | null): void {
    if (this.status() !== 'wrong') return;
    this.show(fen, last || null);
    this.status.set('play');
  }

  protected askHint(): void {
    this.score(false);
    this.hint.set(true);
  }

  protected solution(): void {
    const p = this.puzzle();
    if (!p) return;
    this.score(false);
    this.clearTimers();
    if (this.status() === 'wrong') {
      // La position affichée est celle du mauvais coup : on repart de la ligne juste.
      let fen = p.fen;
      for (const m of p.moves.slice(0, this.step())) fen = m ? (playUci(fen, m)?.fen ?? fen) : fen;
      this.fen.set(fen);
    }
    this.solvedMove.set(playUci(this.fen(), p.moves[this.step()])?.san ?? '');
    this.status.set('shown');
    const play = () => {
      if (this.step() >= p.moves.length) return;
      this.advance(p.moves[this.step()]);
      this.later(700, play);
    };
    play();
  }

  /** Un seul résultat compte par puzzle ; vos erreurs ne touchent pas au classement. */
  private score(success: boolean): void {
    const p = this.puzzle();
    if (!p || this.scored || this.source()) return;
    this.scored = true;
    this.change.set(this.service.record(p, success));
  }

  private advance(uci: string): void {
    const played = playUci(this.fen(), uci);
    if (played) this.show(played.fen, played.uci);
    this.step.update((s) => s + 1);
  }

  private show(fen: string, last: string | null): void {
    this.fen.set(fen);
    this.last.set(last);
  }

  private later(ms: number, run: () => void): void {
    this.timers.push(setTimeout(run, ms));
  }

  private clearTimers(): void {
    this.timers.forEach(clearTimeout);
    this.timers = [];
  }
}

const APOSTROPHES: Record<string, string> = { kings: "King's", queens: "Queen's", bishops: "Bishop's", vant: "Van't", petrovs: "Petrov's", anderssens: "Anderssen's", grunfeld: 'Grünfeld', reti: 'Réti' };

/** « kings_gambit » → « Gambit roi » */
function labelOf(tag: string): string {
  const name = tag
    .split('_')
    .map((w) => APOSTROPHES[w] ?? w.replace(/(^|-)\w/g, (c) => c.toUpperCase()))
    .join(' ');
  return openingFr(name);
}
