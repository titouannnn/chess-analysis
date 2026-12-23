import { Component, ElementRef, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideArrowUpDown, lucideChevronFirst, lucideChevronLast, lucideChevronLeft, lucideChevronRight, lucideCpu } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmTextarea } from '@spartan-ng/helm/textarea';
import { HlmToggleGroupImports } from '@spartan-ng/helm/toggle-group';
import { OpeningClassifier, openingFr } from '../../core/chess/openings';
import { INITIAL_FEN, boardInfo, playUci, pvToSans } from '../../core/chess/position';
import { MoveTree, PgnError, TreeNode, colorOfPly, moveNumber, readNotation } from '../../core/chess/tree';
import { OpeningsService } from '../../core/data/openings.service';
import { Evaluation, GameAnalysis, MOVE_CLASSES, MoveClass, formatEval, isEquivalent, winPercent } from '../../core/engine/analysis';
import { ANALYSIS_LEVELS, AnalysisLevel, AnalysisService } from '../../core/engine/analysis.service';
import { LibraryStore } from '../../core/library.store';
import { Color, Game, opposite } from '../../core/models';
import { SettingsStore } from '../../core/settings.store';
import { Arrow, Board } from '../../ui/board';
import { EvalBar } from '../../ui/eval-bar';
import { EvalGraph } from '../../ui/eval-graph';
import { formatClock, formatDate, formatPercent, formatTimeControl } from '../../ui/format';
import { LiveEngine } from './live-engine';
import { layoutMoves } from './moves-view';

interface Players {
  white: string;
  black: string;
  whiteRating?: number;
  blackRating?: number;
  result: string;
}

interface Mistake {
  /** Position de départ de l'exercice. */
  node: TreeNode;
  played: TreeNode;
  best: string;
  evaluation: Evaluation;
  class: MoveClass;
}

type RetryStatus = 'find' | 'checking' | 'solved' | 'wrong' | 'shown';

const RETRY_CLASSES: readonly MoveClass[] = ['mistake', 'blunder'];
/** Le résumé va à l'essentiel ; le détail se lit coup par coup. */
const COUNTED: readonly MoveClass[] = ['best', 'inaccuracy', 'mistake', 'blunder'];
const FINE: readonly MoveClass[] = ['book', 'best', 'excellent'];

@Component({
  selector: 'ca-analysis',
  imports: [FormsModule, RouterLink, NgIcon, HlmButton, HlmTextarea, HlmToggleGroupImports, Board, EvalBar, EvalGraph],
  providers: [LiveEngine, provideIcons({ lucideChevronFirst, lucideChevronLeft, lucideChevronRight, lucideChevronLast, lucideArrowUpDown, lucideCpu })],
  templateUrl: './analysis.html',
  styleUrl: './analysis.css',
  host: { '(window:keydown)': 'onKey($event)' },
})
export class Analysis {
  readonly gameId = input<string>();
  /** Suite de coups venue de l'explorateur : ?coups=e4 e5 Nf3 */
  readonly coups = input<string>();

  protected readonly library = inject(LibraryStore);
  protected readonly settings = inject(SettingsStore);
  protected readonly analysis = inject(AnalysisService);
  protected readonly live = inject(LiveEngine);
  private readonly router = inject(Router);
  private readonly moveList = viewChild<ElementRef<HTMLElement>>('moveList');
  private readonly retryBoard = viewChild(Board);
  private readonly book = signal<OpeningClassifier | null>(null);

  /* ---------- Partie affichée ---------- */

  private readonly tree = signal(new MoveTree());
  /** L'arbre est modifié sur place : ce compteur signale les changements. */
  private readonly version = signal(0);
  protected readonly node = signal<TreeNode>(this.tree().root);
  protected readonly game = signal<Game | null>(null);
  protected readonly players = signal<Players | null>(null);
  protected readonly orientation = signal<Color>('white');
  protected readonly missing = signal(false);

  protected readonly rows = computed(() => {
    this.version();
    this.settings.notation();
    return layoutMoves(this.tree(), (s) => this.settings.san(s));
  });
  private readonly mainline = computed(() => {
    this.version();
    return this.tree().mainline();
  });
  protected readonly hasMoves = computed(() => this.mainline().length > 0);
  protected readonly onMainline = computed(() => {
    this.version();
    return this.tree().isMainline(this.node());
  });
  /** Rang dans la ligne principale ; en variante, celui du coup d'où elle part. */
  protected readonly ply = computed(() => {
    let n = this.node();
    const tree = this.tree();
    while (!tree.isMainline(n)) n = n.parent!;
    return n.ply - tree.root.ply;
  });
  protected readonly info = computed(() => boardInfo(this.node().fen));
  protected readonly opening = computed(() => {
    const book = this.book();
    if (!book || this.tree().startFen !== INITIAL_FEN) return null;
    const line: string[] = [];
    for (let n = this.node(); n.parent; n = n.parent) line.unshift(n.san);
    const match = book.classify(line.length ? line : this.mainline().map((m) => m.san));
    return match.plies ? { eco: match.eco, name: openingFr(match.name) } : null;
  });
  protected readonly clocks = computed(() => {
    const clocks = this.game()?.clocks;
    if (!clocks) return null;
    const ply = this.ply();
    const at = (color: Color) => {
      const last = colorOfPly(ply) === color ? ply : ply - 1;
      return formatClock(clocks[Math.max(last, color === 'white' ? 1 : 2) - 1] ?? clocks[0]);
    };
    return { white: at('white'), black: at('black') };
  });

  /* ---------- Import ---------- */

  protected readonly text = signal('');
  protected readonly importError = signal('');
  protected readonly importing = signal(false);

  /* ---------- Rapport ---------- */

  protected readonly report = signal<GameAnalysis | null>(null);
  protected readonly progress = signal<number | null>(null);
  protected readonly analysisError = signal('');
  private abort: AbortController | null = null;
  protected readonly levels = (Object.keys(ANALYSIS_LEVELS) as AnalysisLevel[]).map((value) => ({ value, label: ANALYSIS_LEVELS[value].label }));
  protected readonly sans = computed(() => this.mainline().map((n) => this.settings.san(n.san)));

  protected readonly counts = computed(() => {
    const r = this.report();
    if (!r) return [];
    const offset = this.tree().root.ply;
    return COUNTED.map((cls) => {
      const count = { white: 0, black: 0 };
      r.reports.forEach((m, i) => m.class === cls && count[colorOfPly(i + 1 + offset)]++);
      return { cls, label: MOVE_CLASSES[cls].plural, glyph: MOVE_CLASSES[cls].glyph, ...count };
    });
  });
  protected readonly current = computed(() => {
    const r = this.report();
    const ply = this.ply();
    if (!r || !ply || !this.onMainline()) return null;
    const move = r.reports[ply - 1];
    if (!move) return null;
    const best = r.evals[ply - 1].best;
    const parent = this.node().parent!;
    const bestSan = best && !FINE.includes(move.class) ? playUci(parent.fen, best)?.san : undefined;
    return { ...move, label: MOVE_CLASSES[move.class].label, best: bestSan ? this.settings.san(bestSan) : null };
  });
  /** Évaluation de la position : le moteur en direct prime sur le rapport. */
  protected readonly evaluation = computed<Evaluation | null>(() => {
    const over = this.info().over;
    if (over) return { over, depth: 0 };
    const live = this.live.lines()[0];
    if (live && this.live.fen() === this.node().fen) return live;
    return this.onMainline() ? (this.report()?.evals[this.ply()] ?? null) : null;
  });

  /* ---------- Moteur en direct ---------- */

  protected readonly engineOn = signal(false);
  protected readonly lines = computed(() =>
    this.live.lines().map((l) => ({
      rank: l.rank,
      uci: l.best!,
      text: formatEval(l),
      good: winPercent(l) >= 50,
      sans: numbered(this.node().ply, pvToSans(this.node().fen, l.pv ?? [], 10).map((s) => this.settings.san(s))),
    })),
  );
  protected readonly depth = computed(() => this.live.lines()[0]?.depth ?? 0);

  protected readonly arrows = computed<Arrow[]>(() => {
    if (this.retry()) return this.retryArrows();
    const lines = this.live.lines();
    if (this.engineOn() && lines.length) {
      return lines.filter((l) => l.best).map((l, i) => ({ uci: l.best!, kind: i ? 'alt' : 'best' }) as Arrow).reverse();
    }
    // Hors moteur : le coup qu'il fallait jouer à la place du dernier.
    const c = this.current();
    const best = this.report()?.evals[this.ply() - 1]?.best;
    return c?.best && best && c.loss >= 5 ? [{ uci: best, kind: 'best' }] : [];
  });

  /* ---------- Rejouer ses erreurs ---------- */

  protected readonly retry = signal<{ list: Mistake[]; index: number; status: RetryStatus; tried: TreeNode | null; solved: number } | null>(null);
  protected readonly mistakes = computed(() => {
    const r = this.report();
    const main = this.mainline();
    const out: Record<Color, Mistake[]> = { white: [], black: [] };
    if (!r) return out;
    r.reports.forEach((m, i) => {
      const best = r.evals[i].best;
      const node = main[i]?.parent;
      if (!node || !best || !RETRY_CLASSES.includes(m.class)) return;
      out[colorOfPly(node.ply + 1)].push({ node, played: main[i], best, evaluation: r.evals[i], class: m.class });
    });
    return out;
  });
  protected readonly exercise = computed(() => {
    const s = this.retry();
    return s ? s.list[s.index] : null;
  });
  private readonly retryArrows = computed<Arrow[]>(() => {
    const s = this.retry();
    const e = this.exercise();
    if (!s || !e) return [];
    if (s.status === 'find') return [{ uci: e.played.uci, kind: 'played' }];
    return s.status === 'shown' ? [{ uci: e.best, kind: 'best' }] : [];
  });

  protected readonly boardFen = computed(() => this.retry()?.tried?.fen ?? this.exercise()?.node.fen ?? this.node().fen);
  protected readonly boardLast = computed(() => (this.retry()?.tried ?? this.exercise()?.node ?? this.node()).uci || null);
  protected readonly boardMovable = computed<Color | 'both' | null>(() => {
    const s = this.retry();
    if (!s) return 'both';
    return s.status === 'find' ? colorOfPly(s.list[s.index].node.ply + 1) : null;
  });

  protected readonly copied = signal<'pgn' | 'fen' | null>(null);

  protected readonly percent = formatPercent;
  protected readonly date = formatDate;
  protected readonly timeControl = formatTimeControl;
  protected readonly evalText = formatEval;
  protected readonly moveNumber = moveNumber;
  protected readonly classes = MOVE_CLASSES;
  protected readonly sides: readonly Color[] = ['white', 'black'];
  protected readonly opposite = opposite;
  protected readonly colorOfPly = colorOfPly;

  constructor() {
    inject(OpeningsService)
      .classifier()
      .then((c) => this.book.set(c))
      .catch(() => undefined);

    // Ouvre la partie de l'adresse dès que la bibliothèque est prête.
    let opened: string | undefined;
    effect(() => {
      const id = this.gameId();
      const coups = this.coups();
      const games = this.library.games();
      untracked(() => {
        const wanted = id ?? (coups ? `coups:${coups}` : '');
        if (wanted === opened) return;
        if (id) {
          const game = games.find((g) => g.id === id);
          if (game) {
            opened = wanted;
            this.openGame(game);
          } else void this.library.restore().then(() => this.missing.set(!this.library.find(id)));
        } else {
          opened = wanted;
          this.load(coups ? MoveTree.fromSans(coups.split(' ')) : new MoveTree(), null, null);
          if (coups) this.select(this.mainline().at(-1) ?? this.tree().root);
        }
      });
    });

    effect(() => {
      const fen = this.node().fen;
      const on = this.engineOn() && !this.retry() && this.progress() === null;
      untracked(() => (on ? this.live.follow(fen) : this.live.pause()));
    });

    // Garde le coup courant visible, sans faire défiler la page.
    effect(() => {
      const id = this.node().id;
      const list = this.moveList()?.nativeElement;
      if (!list) return;
      requestAnimationFrame(() => {
        const el = list.querySelector<HTMLElement>(`[data-node="${id}"]`);
        if (!el) return void (list.scrollTop = 0);
        const top = el.offsetTop;
        if (top < list.scrollTop + 40 || top > list.scrollTop + list.clientHeight - 60) list.scrollTop = top - list.clientHeight / 2;
      });
    });
  }

  ngOnDestroy(): void {
    this.abort?.abort();
  }

  /* ---------- Chargement ---------- */

  private openGame(g: Game): void {
    const mine = this.library.profile()?.username ?? 'Vous';
    const white = g.color === 'white';
    const result = g.outcome === 'draw' ? '½-½' : (g.outcome === 'win') === white ? '1-0' : '0-1';
    this.load(
      MoveTree.fromSans(g.moves.split(' ')),
      {
        white: white ? mine : g.opponent,
        black: white ? g.opponent : mine,
        whiteRating: (white ? g.rating : g.opponentRating) || undefined,
        blackRating: (white ? g.opponentRating : g.rating) || undefined,
        result,
      },
      g,
    );
    this.orientation.set(g.color);
  }

  private load(tree: MoveTree, players: Players | null, game: Game | null): void {
    this.cancelAnalysis();
    this.retry.set(null);
    this.missing.set(false);
    this.analysisError.set('');
    this.tree.set(tree);
    this.version.update((v) => v + 1);
    this.node.set(tree.root);
    this.players.set(players);
    this.game.set(game);
    this.report.set(tree.startFen === INITIAL_FEN ? (this.analysis.cached(tree.mainline().map((n) => n.san).join(' ')) ?? null) : null);
  }

  protected importText(): void {
    try {
      const { tree, info } = readNotation(this.text());
      const rating = (k: string) => Number(info?.headers.get(k)) || undefined;
      this.load(tree, info && { white: info.white, black: info.black, whiteRating: rating('WhiteElo'), blackRating: rating('BlackElo'), result: info.result }, null);
      this.importing.set(false);
      this.importError.set('');
      this.text.set('');
      if (tree.root.children.length) void this.analyse();
      else this.engineOn.set(true);
    } catch (e) {
      if (!(e instanceof PgnError)) console.error(e);
      this.importError.set(e instanceof PgnError ? e.message : 'Ce texte est illisible.');
    }
  }

  protected async importFile(event: Event): Promise<void> {
    const field = event.target as HTMLInputElement;
    const file = field.files?.[0];
    field.value = '';
    if (!file) return;
    this.text.set(await file.text());
    this.importText();
  }

  protected newBoard(): void {
    if (this.gameId() || this.coups()) void this.router.navigate(['/analyse']);
    else this.load(new MoveTree(), null, null);
    this.importing.set(false);
  }

  /* ---------- Analyse ---------- */

  protected async analyse(): Promise<void> {
    const tree = this.tree();
    const abort = (this.abort = new AbortController());
    this.progress.set(0);
    this.analysisError.set('');
    try {
      const report = await this.analysis.analyse(
        tree.mainline().map((n) => n.san),
        { level: this.settings.level(), startFen: tree.startFen, signal: abort.signal, onProgress: (p) => this.abort === abort && this.progress.set(p) },
      );
      if (this.tree() === tree) this.report.set(report);
    } catch {
      if (!abort.signal.aborted) this.analysisError.set("L'analyse a échoué. Rechargez la page, puis réessayez.");
    } finally {
      if (this.abort === abort) this.progress.set(null);
    }
  }

  protected cancelAnalysis(): void {
    this.abort?.abort();
    // L'analyse peut attendre son tour derrière un lot : l'interface n'attend pas.
    this.progress.set(null);
  }

  /* ---------- Navigation ---------- */

  protected select(node: TreeNode): void {
    if (this.retry()) this.retry.set(null);
    this.node.set(node);
  }

  protected goToPly(ply: number): void {
    this.select(ply === 0 ? this.tree().root : (this.mainline()[ply - 1] ?? this.node()));
  }

  protected step(delta: -1 | 1): void {
    const next = delta < 0 ? this.node().parent : this.node().children[0];
    if (next) this.select(next);
  }

  protected toEnd(): void {
    let n = this.node();
    while (n.children.length) n = n.children[0];
    this.select(n);
  }

  protected flip(): void {
    this.orientation.update(opposite);
  }

  protected onPlay(uci: string): void {
    if (this.retry()) return void this.tryMove(uci);
    const before = this.mainline().length;
    const next = this.tree().play(this.node(), uci);
    if (!next) return;
    this.version.update((v) => v + 1);
    // Prolonger la ligne principale périme le rapport.
    if (this.mainline().length !== before) this.report.set(null);
    this.node.set(next);
  }

  protected deleteVariation(): void {
    let n = this.node();
    const tree = this.tree();
    while (n.parent && n.parent.children[0] === n) n = n.parent;
    if (!n.parent) return;
    this.node.set(n.parent);
    tree.remove(n);
    this.version.update((v) => v + 1);
  }

  /* ---------- Rejouer ses erreurs ---------- */

  protected startRetry(color: Color): void {
    const list = this.mistakes()[color];
    if (!list.length) return;
    this.orientation.set(color);
    this.retry.set({ list, index: 0, status: 'find', tried: null, solved: 0 });
  }

  private async tryMove(uci: string): Promise<void> {
    const s = this.retry();
    const e = this.exercise();
    if (!s || !e || s.status !== 'find') return;
    const played = playUci(e.node.fen, uci);
    if (!played) return this.retryBoard()?.reset();
    const tried: TreeNode = { id: -1, parent: null, children: [], ply: e.node.ply + 1, ...played };
    const settle = (ok: boolean) => this.retry.update((x) => x && { ...x, tried, status: ok ? 'solved' : 'wrong', solved: x.solved + (ok ? 1 : 0) });
    if (played.uci === e.best || boardInfo(played.fen).over === colorOfPly(tried.ply)) return settle(true);
    if (played.uci === e.played.uci) return settle(false);

    // Un autre coup peut être aussi bon que celui du moteur : on vérifie.
    this.retry.set({ ...s, tried, status: 'checking' });
    const line = await this.live.evaluate(played.fen, 14).catch(() => null);
    if (this.exercise() !== e || this.retry()?.tried !== tried) return;
    settle(line !== null && isEquivalent(e.evaluation, line, colorOfPly(tried.ply)));
  }

  protected retryAgain(): void {
    this.retry.update((s) => s && { ...s, status: 'find', tried: null });
  }

  protected showSolution(): void {
    this.retry.update((s) => s && { ...s, status: 'shown', tried: null });
  }

  protected nextMistake(delta: number): void {
    this.retry.update((s) => s && { ...s, index: s.index + delta, status: 'find', tried: null });
  }

  protected quitRetry(): void {
    const e = this.exercise();
    this.retry.set(null);
    if (e) this.node.set(e.played);
  }

  protected bestSan(e: Mistake): string {
    const san = playUci(e.node.fen, e.best)?.san;
    return san ? this.settings.san(san) : '';
  }

  /* ---------- Divers ---------- */

  protected async copy(kind: 'pgn' | 'fen'): Promise<void> {
    const p = this.players();
    const text =
      kind === 'fen'
        ? this.node().fen
        : this.tree().toPgn(p ? { White: p.white, Black: p.black, Result: p.result.replaceAll('½', '1/2') } : {});
    try {
      await navigator.clipboard.writeText(text);
      this.copied.set(kind);
      setTimeout(() => this.copied.set(null), 1600);
    } catch {
      // Presse-papiers refusé : on laisse le texte à copier à la main.
      window.prompt('Copiez ce texte :', text);
    }
  }

  protected onKey(e: KeyboardEvent): void {
    const t = e.target as HTMLElement;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
    switch (e.key) {
      case 'ArrowLeft':
        this.step(-1);
        break;
      case 'ArrowRight':
        this.step(1);
        break;
      case 'ArrowUp':
      case 'Home':
        this.goToPly(0);
        break;
      case 'ArrowDown':
      case 'End':
        this.toEnd();
        break;
      case 'f':
        this.flip();
        break;
      case 'm':
        this.engineOn.update((v) => !v);
        break;
      default:
        return;
    }
    e.preventDefault();
  }
}

function numbered(ply: number, sans: string[]): string {
  return sans
    .map((s, i) => {
      const p = ply + i + 1;
      return p % 2 === 1 ? `${(p + 1) / 2}. ${s}` : i === 0 ? `${p / 2}… ${s}` : s;
    })
    .join(' ');
}
