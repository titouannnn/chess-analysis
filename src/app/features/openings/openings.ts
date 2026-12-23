import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { OpeningClassifier, familyFr, openingFamily, openingFr, openingTag } from '../../core/chess/openings';
import { INITIAL_FEN, playSans, playUci } from '../../core/chess/position';
import { OpeningsService } from '../../core/data/openings.service';
import { LibraryStore } from '../../core/library.store';
import type { Color, Game } from '../../core/models';
import { SettingsStore } from '../../core/settings.store';
import { OpeningStat, explore, openingStats, scoreOf } from '../../core/stats/stats';
import { Board } from '../../ui/board';
import { FilterBar } from '../../ui/filter-bar';
import { formatDate, formatNumber, formatPercent, plural } from '../../ui/format';
import { Icon } from '../../ui/icon';
import { NoGames } from '../../ui/no-games';
import { WdlBar } from '../../ui/wdl-bar';

type SortKey = 'total' | 'score';

@Component({
  selector: 'ca-openings',
  imports: [FormsModule, RouterLink, Board, WdlBar, FilterBar, NoGames, Icon],
  templateUrl: './openings.html',
  styleUrl: './openings.css',
  host: { '(window:keydown)': 'onKey($event)' },
})
export class Openings {
  /** Liens venant du tableau de bord : ?famille=Italian Game&couleur=white */
  readonly famille = input<string>();
  readonly couleur = input<string>();

  protected readonly library = inject(LibraryStore);
  protected readonly settings = inject(SettingsStore);
  private readonly router = inject(Router);
  private readonly book = signal<OpeningClassifier | null>(null);

  /** Coups joués depuis la position initiale, en SAN. */
  protected readonly line = signal<readonly string[]>([]);
  private readonly flipped = signal(false);

  private readonly played = computed(() => playSans(this.line()));
  protected readonly fen = computed(() => this.played().at(-1)?.fen ?? INITIAL_FEN);
  protected readonly last = computed(() => this.played().at(-1)?.uci ?? null);
  protected readonly orientation = computed<Color>(() => {
    const base = this.library.filters().color === 'black' ? 'black' : 'white';
    return this.flipped() ? (base === 'white' ? 'black' : 'white') : base;
  });
  protected readonly name = computed(() => {
    const line = this.line();
    if (!line.length) return 'Position de départ';
    const match = this.book()?.classify(line);
    return match && match.plies ? openingFr(match.name) : 'Hors des ouvertures connues';
  });

  protected readonly explored = computed(() => explore(this.library.filtered(), this.line()));
  protected readonly moves = computed(() => {
    const { moves, here } = this.explored();
    return moves.slice(0, 8).map((m) => ({ ...m, share: (m.total / here.total) * 100 }));
  });
  protected readonly hereScore = computed(() => scoreOf(this.explored().here));
  protected readonly toMove = computed(() => (this.line().length % 2 ? 'Noirs' : 'Blancs'));
  protected readonly crumbs = computed(() =>
    this.line().map((san, i) => ({ text: `${i % 2 ? '' : `${i / 2 + 1}. `}${this.settings.san(san)}`, plies: i + 1 })),
  );
  protected readonly sample = computed(() => (this.line().length ? this.explored().games.slice(0, 5) : []));

  /* Tableau des ouvertures */
  protected readonly search = signal('');
  protected readonly sort = signal<{ key: SortKey; asc: boolean }>({ key: 'total', asc: false });
  protected readonly minGames = signal(3);
  protected readonly expanded = signal<string | null>(null);
  private readonly stats = computed(() => openingStats(this.library.filtered()).map((s) => ({ ...s, label: openingFr(s.name) })));
  protected readonly families = computed(() => {
    const q = this.search().trim().toLowerCase();
    const { key, asc } = this.sort();
    const list = this.stats().filter((s) => s.total >= this.minGames() && (!q || s.label.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)));
    list.sort((a, b) => (key === 'score' ? b.score - a.score || b.total - a.total : b.total - a.total));
    return asc ? list.reverse() : list;
  });
  protected readonly shown = signal(15);

  protected readonly percent = formatPercent;
  protected readonly number = formatNumber;
  protected readonly plural = plural;
  protected readonly date = formatDate;
  protected readonly tag = openingTag;

  constructor() {
    inject(OpeningsService)
      .classifier()
      .then((c) => this.book.set(c))
      .catch(() => undefined);

    // Un lien vers une ouverture précise attend que les parties soient là.
    let applied = '';
    effect(() => {
      const family = this.famille();
      const color = this.couleur();
      if (!family || !this.library.games().length || applied === family + color) return;
      applied = family + color;
      untracked(() => {
        this.library.setFilters({ color: color === 'white' || color === 'black' ? color : 'all' });
        this.show(family);
      });
    });
  }

  protected play(uci: string): void {
    const move = playUci(this.fen(), uci);
    if (move) this.line.update((l) => [...l, move.san]);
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

  /** Place l'échiquier sur le début le plus fréquent de cette ouverture dans vos parties. */
  protected show(name: string): void {
    const isFamily = !name.includes(':') && openingFamily(name) === name;
    const games = this.library.filtered().filter((g) => (isFamily ? openingFamily(g.opening) === name : g.opening === name));
    this.expanded.set(isFamily ? name : openingFamily(name));
    if (games.length) this.line.set(usualLine(games));
  }

  protected toggle(s: OpeningStat): void {
    if (this.expanded() === s.name) this.expanded.set(null);
    else this.show(s.name);
  }

  protected variation(name: string): string {
    const rest = openingFr(name).split('\u00a0: ')[1];
    return rest ? rest.charAt(0).toUpperCase() + rest.slice(1) : 'Sans variante précise';
  }

  protected sortBy(key: SortKey): void {
    this.sort.update((s) => ({ key, asc: s.key === key ? !s.asc : false }));
  }

  protected ariaSort(key: SortKey): 'ascending' | 'descending' | null {
    const s = this.sort();
    return s.key === key ? (s.asc ? 'ascending' : 'descending') : null;
  }

  protected analyse(): void {
    void this.router.navigate(['/analyse'], { queryParams: { coups: this.line().join(' ') } });
  }

  protected family(g: Game): string {
    return familyFr(g.opening);
  }

  protected onKey(e: KeyboardEvent): void {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'ArrowLeft') this.goTo(Math.max(0, this.line().length - 1));
    else if (e.key === 'ArrowRight') {
      const [next] = this.moves();
      if (next) this.push(next.san);
    } else if (e.key === 'f') this.flip();
    else return;
    e.preventDefault();
  }
}

/** Début le plus représenté, coupé là où la plus courte des parties sort de la théorie. */
function usualLine(games: readonly Game[]): string[] {
  const plies = Math.max(1, Math.min(...games.map((g) => g.bookPlies)));
  const count = new Map<string, number>();
  let best = '';
  for (const g of games) {
    const start = g.moves.split(' ', plies).join(' ');
    const n = (count.get(start) ?? 0) + 1;
    count.set(start, n);
    if (n > (count.get(best) ?? 0)) best = start;
  }
  return best.split(' ');
}
