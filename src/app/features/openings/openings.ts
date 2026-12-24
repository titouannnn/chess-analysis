import { Component, computed, effect, inject, input, linkedSignal, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCard } from '@spartan-ng/helm/card';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmNativeSelectImports } from '@spartan-ng/helm/native-select';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { HlmTabsImports } from '@spartan-ng/helm/tabs';
import { option, t } from '../../core/i18n';
import { OpeningClassifier, familyName, openingName, openingTag } from '../../core/chess/openings';
import { INITIAL_FEN, playSans, playUci } from '../../core/chess/position';
import { OpeningsService } from '../../core/data/openings.service';
import { LibraryStore } from '../../core/library.store';
import type { Color } from '../../core/models';
import { SettingsStore } from '../../core/settings.store';
import { explore, openingStats, scoreOf } from '../../core/stats/stats';
import { summarize, verdictOf } from '../../core/stats/verdict';
import { Board } from '../../ui/board';
import { FilterBar } from '../../ui/filter-bar';
import { formatDate, formatNumber, formatPercent, plural } from '../../ui/format';
import { Icon } from '../../ui/icon';
import { NoGames } from '../../ui/no-games';
import { RepertoireTree } from '../../ui/repertoire-tree';
import { OUTCOME_LETTERS } from '../../ui/score-mark';
import { Segmented } from '../../ui/segmented';
import { VerdictMark } from '../../ui/verdict';
import { WdlBar } from '../../ui/wdl-bar';

type SortKey = 'total' | 'score' | 'verdict';

@Component({
  selector: 'ca-openings',
  imports: [FormsModule, RouterLink, HlmButton, HlmCard, HlmInput, HlmNativeSelectImports, HlmTableImports, HlmTabsImports, Board, FilterBar, Icon, NoGames, RepertoireTree, Segmented, VerdictMark, WdlBar],
  templateUrl: './openings.html',
  styleUrl: './openings.css',
  host: { '(window:keydown)': 'onKey($event)' },
})
export class Openings {
  protected readonly t = t;
  /** Position de départ venue d'une fiche : ?moves=e4 e5&color=black */
  readonly startMoves = input<string>(undefined, { alias: 'moves' });
  readonly color = input<string>();

  protected readonly library = inject(LibraryStore);
  protected readonly settings = inject(SettingsStore);
  private readonly router = inject(Router);
  private readonly book = signal<OpeningClassifier | null>(null);

  protected readonly sides: { value: Color; label: string }[] = [
    option('white' as const, 'As White'),
    option('black' as const, 'As Black'),
  ];
  /** Un arbre mélangeant les deux camps n'aurait pas de sens : on en étudie un à la fois. */
  protected readonly side = linkedSignal<Color>(() => {
    const c = this.library.filters().color;
    return c === 'all' ? (this.color() === 'black' ? 'black' : 'white') : c;
  });
  protected readonly sideGames = computed(() => this.library.filtered().filter((g) => g.color === this.side()));

  /** Coups joués depuis la position initiale, en SAN. */
  protected readonly line = signal<readonly string[]>([]);
  private readonly flipped = signal(false);
  private readonly played = computed(() => playSans(this.line()));
  protected readonly fen = computed(() => this.played().at(-1)?.fen ?? INITIAL_FEN);
  protected readonly last = computed(() => this.played().at(-1)?.uci ?? null);
  protected readonly orientation = computed<Color>(() => (this.flipped() ? (this.side() === 'white' ? 'black' : 'white') : this.side()));

  private readonly match = computed(() => {
    const line = this.line();
    const m = line.length ? this.book()?.classify(line) : null;
    return m?.plies ? m : null;
  });
  protected readonly name = computed(() => {
    if (!this.line().length) return this.side() === 'white' ? t('Your repertoire as White') : t('Your repertoire as Black');
    const m = this.match();
    return m ? openingName(m.name) : t('Outside known openings');
  });
  protected readonly sheet = computed(() => {
    const m = this.match();
    return m ? { tag: openingTag(m.name), label: familyName(m.name) } : null;
  });

  protected readonly explored = computed(() => explore(this.sideGames(), this.line()));
  protected readonly moves = computed(() => {
    const { moves, here } = this.explored();
    return moves.slice(0, 12).map((m) => ({ ...m, share: (m.total / here.total) * 100 }));
  });
  protected readonly hereScore = computed(() => scoreOf(this.explored().here));
  protected readonly toMove = computed(() => (this.line().length % 2 ? t('Black') : t('White')));
  protected readonly sample = computed(() => (this.line().length ? this.explored().games.slice(0, 4) : []));
  protected readonly here = computed(() => summarize(this.explored().games));
  protected readonly crumbs = computed(() => this.line().map((san, i) => ({ text: `${i % 2 ? '' : `${i / 2 + 1}. `}${this.settings.san(san)}`, plies: i + 1 })));

  /* Tableau des ouvertures */
  protected readonly search = signal('');
  protected readonly sort = signal<{ key: SortKey; asc: boolean }>({ key: 'total', asc: false });
  protected readonly minGames = signal(3);
  protected readonly shown = signal(15);
  private readonly stats = computed(() => openingStats(this.library.filtered()).map((s) => ({ ...s, label: openingName(s.name), verdict: verdictOf({ z: s.z, n: s.total }) })));
  protected readonly families = computed(() => {
    const q = this.search().trim().toLowerCase();
    const { key, asc } = this.sort();
    const list = this.stats().filter((s) => s.total >= this.minGames() && (!q || s.label.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)));
    // Sans assez de parties, pas de verdict : ces lignes restent en fin de liste.
    const z = (s: (typeof list)[number]) => (s.verdict === '∞' ? (asc ? 1e9 : -1e9) : s.z);
    list.sort((a, b) => (key === 'score' ? b.score - a.score || b.total - a.total : key === 'verdict' ? z(b) - z(a) : b.total - a.total));
    return asc ? list.reverse() : list;
  });

  protected readonly percent = formatPercent;
  protected readonly number = formatNumber;
  protected readonly letters = OUTCOME_LETTERS;
  protected readonly plural = plural;
  protected readonly date = formatDate;
  protected readonly tag = openingTag;

  constructor() {
    inject(OpeningsService)
      .classifier()
      .then((c) => this.book.set(c))
      .catch(() => undefined);
    effect(() => {
      const moves = this.startMoves();
      if (moves) this.line.set(moves.split(' '));
    });
  }

  protected chooseSide(side: Color): void {
    this.side.set(side);
    this.flipped.set(false);
    this.line.set([]);
  }

  protected play(uci: string): void {
    const move = playUci(this.fen(), uci);
    if (move) this.push(move.san);
  }

  protected push(san: string): void {
    this.line.update((l) => [...l, san]);
  }

  protected goTo(plies: number): void {
    this.line.update((l) => l.slice(0, plies));
  }

  protected flip(): void {
    this.flipped.update((f) => !f);
  }

  protected sortBy(key: SortKey): void {
    this.sort.update((s) => ({ key, asc: s.key === key ? !s.asc : false }));
  }

  protected ariaSort(key: SortKey): 'ascending' | 'descending' | null {
    const s = this.sort();
    return s.key === key ? (s.asc ? 'ascending' : 'descending') : null;
  }

  protected analyse(): void {
    void this.router.navigate(['/analysis'], { queryParams: { moves: this.line().join(' ') } });
  }

  protected onKey(e: KeyboardEvent): void {
    if (/^(INPUT|SELECT|TEXTAREA)$/.test((e.target as HTMLElement).tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
    // Dans un groupe de boutons, les flèches servent déjà à passer de l'un à l'autre.
    if ((e.target as HTMLElement).closest('[role=group],[role=radiogroup]')) return;
    if (e.key === 'ArrowLeft') this.goTo(Math.max(0, this.line().length - 1));
    else if (e.key === 'ArrowRight') {
      const [next] = this.moves();
      if (next) this.push(next.san);
    } else if (e.key === 'f') this.flip();
    else return;
    e.preventDefault();
  }
}
