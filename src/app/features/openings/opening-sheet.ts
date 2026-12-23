import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCard } from '@spartan-ng/helm/card';
import { HlmNativeSelectImports } from '@spartan-ng/helm/native-select';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { HlmTabsImports } from '@spartan-ng/helm/tabs';
import { openingFamily, openingFr, openingTag } from '../../core/chess/openings';
import { INITIAL_FEN, playSans, playUci } from '../../core/chess/position';
import { AnalysisService } from '../../core/engine/analysis.service';
import { LibraryStore } from '../../core/library.store';
import { Game, TERMINATION_LABELS } from '../../core/models';
import { SettingsStore } from '../../core/settings.store';
import { balance, deviations, engineReport, overview, quarters } from '../../core/stats/opening-report';
import { openingStats, terminations } from '../../core/stats/stats';
import { VERDICT_LABELS, performanceRating, verdictOf } from '../../core/stats/verdict';
import { Board } from '../../ui/board';
import { Breakdown } from '../../ui/breakdown';
import { ClockChart } from '../../ui/clock-chart';
import { FilterBar } from '../../ui/filter-bar';
import { formatDate, formatNumber, formatPercent, plural, signed } from '../../ui/format';
import { LineChart } from '../../ui/line-chart';
import { Mosaic } from '../../ui/mosaic';
import { NoGames } from '../../ui/no-games';
import { ScoreMark } from '../../ui/score-mark';
import { VerdictMark } from '../../ui/verdict';
import { WdlBar } from '../../ui/wdl-bar';

/** Tout ce que l'on sait d'une ouverture, du plus simple au plus fouillé. */
@Component({
  selector: 'ca-opening-sheet',
  imports: [RouterLink, HlmButton, HlmCard, HlmNativeSelectImports, HlmTableImports, HlmTabsImports, Board, Breakdown, ClockChart, FilterBar, LineChart, Mosaic, NoGames, ScoreMark, VerdictMark, WdlBar],
  templateUrl: './opening-sheet.html',
  styles: `
    .big {
      font-size: 48px;
      font-weight: 700;
      letter-spacing: -0.02em;
      line-height: 1;
    }
    .brief {
      display: flex;
      flex-wrap: wrap;
      gap: 8px 32px;
    }
    .brief dt {
      color: var(--muted-foreground);
      font-size: 13px;
    }
    .brief dd {
      font-size: 20px;
      font-weight: 650;
    }
    .row-link {
      color: var(--foreground);
      font-weight: 600;
      text-decoration: none;
    }
    .row-link::after {
      position: absolute;
      inset: 0;
      content: '';
    }
    .facts > div {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 16px;
      padding: 11px 0;
      border-bottom: 1px solid var(--border);
    }
    .facts dt {
      color: var(--muted-foreground);
    }
    .facts dd {
      font-size: 16px;
      font-weight: 700;
      text-align: right;
    }
  `,
})
export class OpeningSheet {
  readonly tag = input.required<string>();
  readonly couleur = input<string>();

  protected readonly library = inject(LibraryStore);
  protected readonly settings = inject(SettingsStore);
  protected readonly analysis = inject(AnalysisService);
  private readonly router = inject(Router);

  protected readonly variation = signal('all');
  private readonly family = computed(() => this.library.filtered().filter((g) => openingTag(g.opening) === this.tag()));
  protected readonly games = computed(() => {
    const v = this.variation();
    return v === 'all' ? this.family() : this.family().filter((g) => g.opening === v);
  });
  /** Le nom vient de toutes les parties : il reste affiché même si les filtres ne laissent rien. */
  protected readonly name = computed(() => {
    const g = this.library.games().find((x) => openingTag(x.opening) === this.tag());
    return g ? openingFr(openingFamily(g.opening)) : 'Ouverture';
  });
  protected readonly variations = computed(() =>
    (openingStats(this.family())[0]?.variations ?? []).map((v) => ({ ...v, label: shortName(v.name), verdict: verdictOf({ z: v.z, n: v.total }), performance: performanceRating(this.family().filter((g) => g.opening === v.name)) })),
  );
  protected readonly choices = computed(() => [{ value: 'all', label: 'Toutes les variantes' }, ...this.variations().map((v) => ({ value: v.name, label: `${v.label} (${v.total})` }))]);

  protected readonly report = computed(() => overview(this.games()));
  protected readonly share = computed(() => (this.games().length / this.library.filtered().length) * 100);
  protected readonly balance = computed(() => balance(this.games()));
  protected readonly quarters = computed(() => quarters(this.games()).slice(0, 12));
  protected readonly deviations = computed(() => deviations(this.games()));
  protected readonly endings = computed(() =>
    (['win', 'loss'] as const).map((outcome) => {
      const rows = terminations(this.games(), outcome);
      const total = rows.reduce((s, r) => s + r.count, 0);
      return { title: outcome === 'win' ? 'Comment vous gagnez' : 'Comment vous perdez', color: `var(--${outcome})`, rows: rows.map((r) => ({ label: TERMINATION_LABELS[r.reason], share: (r.count / total) * 100 })) };
    }),
  );
  protected readonly engine = computed(() => engineReport(this.games(), this.analysis.analyses()));
  protected readonly mistakes = computed(() =>
    this.engine().mistakes.map((m) => ({
      ...m,
      side: m.games[0].color,
      last: playSans(m.line).at(-1)?.uci ?? null,
      playedUci: playSans([m.san], m.fen)[0]?.uci ?? '',
      played: this.settings.san(m.san),
      better: this.settings.san(playUci(m.fen, m.best)?.san ?? m.best),
      moves: m.line.join(' '),
    })),
  );
  protected readonly toAnalyse = computed(() => {
    const done = this.analysis.analyses();
    return this.games().filter((g) => !done.has(g.moves)).slice(0, 10);
  });

  /** Début le plus fréquent dans cette ouverture, pour l'échiquier d'en-tête. */
  protected readonly usual = computed(() => {
    const games = this.games();
    const plies = Math.max(1, Math.min(...games.map((g) => g.bookPlies)));
    const count = new Map<string, number>();
    for (const g of games) {
      const k = g.moves.split(' ', plies).join(' ');
      count.set(k, (count.get(k) ?? 0) + 1);
    }
    const line = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
    const last = line ? playSans(line.split(' ')).at(-1) : undefined;
    return { line, fen: last?.fen ?? INITIAL_FEN, last: last?.uci ?? null, text: line ? line.split(' ').map((s, i) => (i % 2 ? '' : `${i / 2 + 1}. `) + this.settings.san(s)).join(' ') : '' };
  });
  protected readonly side = computed(() => {
    const c = this.library.filters().color;
    return c !== 'all' ? c : this.games().filter((g) => g.color === 'white').length * 2 >= this.games().length ? 'white' : 'black';
  });
  protected readonly shown = signal(12);

  protected readonly labels = VERDICT_LABELS;
  protected readonly percent = formatPercent;
  protected readonly number = formatNumber;
  protected readonly signed = signed;
  protected readonly plural = plural;
  protected readonly date = formatDate;
  protected readonly decimal = (n: number): string => n.toFixed(1).replace('.', ',');

  constructor() {
    effect(() => {
      const c = this.couleur();
      this.tag();
      untracked(() => {
        this.variation.set('all');
        this.shown.set(12);
        if (c === 'white' || c === 'black') this.library.setFilters({ color: c });
      });
    });
  }

  protected sanLine(line: readonly string[]): string {
    return line.map((s, i) => (i % 2 ? '' : `${i / 2 + 1}. `) + this.settings.san(s)).join(' ');
  }

  protected analyse(): void {
    void this.analysis.analyseMany(this.toAnalyse(), this.settings.level());
  }

  protected openGame(g: Game): void {
    void this.router.navigate(['/analyse', g.id]);
  }
}

function shortName(name: string): string {
  const rest = openingFr(name).split('\u00a0: ')[1];
  return rest ? rest.charAt(0).toUpperCase() + rest.slice(1) : 'Sans variante précise';
}
