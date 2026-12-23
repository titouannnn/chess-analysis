import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCard } from '@spartan-ng/helm/card';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { HlmTabsImports } from '@spartan-ng/helm/tabs';
import { familyFr, openingFr, openingTag } from '../../core/chess/openings';
import { PHASE_LABELS } from '../../core/engine/analysis';
import { AnalysisService } from '../../core/engine/analysis.service';
import { LibraryStore } from '../../core/library.store';
import { Game, OUTCOME_LABELS, Outcome, TERMINATION_LABELS, TIME_CLASSES, TIME_CLASS_LABELS, TimeClass } from '../../core/models';
import { SettingsStore } from '../../core/settings.store';
import { phaseStats } from '../../core/stats/phases';
import {
  HeatCell,
  SLOTS,
  WEEKDAYS,
  insights,
  mainTimeClass,
  activity,
  overPerformance,
  ratingSeries,
  scoreOf,
  streaks,
  tally,
  terminations,
  weekHeatmap,
} from '../../core/stats/stats';
import { Breakdown } from '../../ui/breakdown';
import { ClockChart } from '../../ui/clock-chart';
import { ColumnChart } from '../../ui/column-chart';
import { FilterBar } from '../../ui/filter-bar';
import { formatDate, formatNumber, formatPercent, plural, signed } from '../../ui/format';
import { Icon } from '../../ui/icon';
import { LineChart } from '../../ui/line-chart';
import { Mosaic } from '../../ui/mosaic';
import { NoGames } from '../../ui/no-games';
import { Segmented } from '../../ui/segmented';
import { WdlBar } from '../../ui/wdl-bar';

@Component({
  selector: 'ca-dashboard',
  imports: [RouterLink, HlmButton, HlmCard, HlmTableImports, HlmTabsImports, Breakdown, ClockChart, Mosaic, FilterBar, NoGames, LineChart, ColumnChart, WdlBar, Segmented, Icon],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
})
export class Dashboard {
  /** Adresse partageable : ?joueur=pseudo&site=lichess */
  readonly joueur = input<string>();
  readonly site = input<string>();

  protected readonly library = inject(LibraryStore);
  protected readonly analysis = inject(AnalysisService);
  private readonly settings = inject(SettingsStore);
  private readonly router = inject(Router);
  protected readonly games = this.library.filtered;

  protected readonly tally = computed(() => tally(this.games()));
  protected readonly score = computed(() => scoreOf(this.tally()));
  /** Ce que prédit l'écart de classement avec les adversaires rencontrés. */
  protected readonly expected = computed(() => this.score() - overPerformance(this.games()).delta);
  protected readonly streaks = computed(() => streaks(this.games()));

  /* Classement : une seule cadence à la fois, elles ne se comparent pas. */
  private readonly chosen = signal<TimeClass | null>(null);
  protected readonly ratingClasses = computed(() => {
    const present = new Set(this.games().filter((g) => g.rated && g.rating).map((g) => g.timeClass));
    return TIME_CLASSES.filter((t) => present.has(t)).map((value) => ({ value, label: TIME_CLASS_LABELS[value] }));
  });
  protected readonly ratingClass = computed<TimeClass | null>(() => {
    const options = this.ratingClasses().map((o) => o.value);
    const wanted = this.chosen();
    if (wanted && options.includes(wanted)) return wanted;
    const main = mainTimeClass(this.games());
    return main && options.includes(main) ? main : (options[0] ?? null);
  });
  protected readonly rating = computed(() => {
    const tc = this.ratingClass();
    const points = tc ? ratingSeries(this.games(), tc) : [];
    if (!points.length) return null;
    const peak = points.reduce((a, b) => (b.value > a.value ? b : a));
    const last = points[points.length - 1];
    return { points, last: last.value, change: last.value - points[0].value, peak: peak.value, peakDate: formatDate(peak.date) };
  });

  protected readonly months = computed(() => activity(this.games()));

  protected readonly heat = computed(() => {
    const cells = weekHeatmap(this.games());
    const max = Math.max(1, ...cells.map((c) => c.total));
    return WEEKDAYS.map((day, i) => ({
      day,
      cells: cells.slice(i * SLOTS.length, (i + 1) * SLOTS.length).map((c) => ({ ...c, level: c.total ? Math.ceil((c.total / max) * 4) : 0, text: this.describe(c) })),
    }));
  });
  protected readonly slots = SLOTS;
  protected readonly cell = signal<string | null>(null);

  protected readonly endings = computed(() =>
    (['win', 'loss', 'draw'] as Outcome[]).map((outcome) => {
      const rows = terminations(this.games(), outcome);
      const total = rows.reduce((s, r) => s + r.count, 0);
      return {
        outcome,
        title: `${OUTCOME_LABELS[outcome]}s`,
        total,
        rows: rows.map((r) => ({ label: TERMINATION_LABELS[r.reason], count: r.count, share: (r.count / total) * 100 })),
      };
    }),
  );

  private readonly allInsights = computed(() => insights(this.games(), familyFr));
  protected readonly strengths = computed(() => this.allInsights().filter((i) => i.tone === 'good').slice(0, 4));
  protected readonly weaknesses = computed(() => this.allInsights().filter((i) => i.tone === 'bad').slice(0, 4));

  protected readonly accuracy = computed(() => {
    const known = this.games().filter((g) => g.accuracy != null);
    return known.length ? { value: known.reduce((s, g) => s + g.accuracy!, 0) / known.length, count: known.length } : null;
  });

  /* Qualité de jeu, sur les parties analysées par Stockfish. */
  protected readonly phases = computed(() => {
    const { games, phases } = phaseStats(this.games(), this.analysis.analyses());
    const played = phases.filter((p) => p.moves > 0);
    const rate = (p: (typeof played)[number]) => (p.errors / p.moves) * 100;
    const worst = games >= 3 ? played.filter((p) => p.moves >= 30).sort((a, b) => rate(b) - rate(a))[0]?.phase : undefined;
    return { games, rows: played.map((p) => ({ ...p, label: PHASE_LABELS[p.phase], rate: rate(p), worst: p.phase === worst })) };
  });
  protected readonly toAnalyse = computed(() => {
    const analyses = this.analysis.analyses();
    return this.games().filter((g) => !analyses.has(g.moves)).slice(0, 10);
  });

  protected readonly recent = computed(() => this.games().slice(0, 6));

  protected readonly number = formatNumber;
  protected readonly percent = formatPercent;
  protected readonly signed = signed;
  protected readonly plural = plural;
  protected readonly date = formatDate;
  protected readonly opening = openingFr;
  protected readonly tag = openingTag;

  constructor() {
    effect(() => {
      const player = this.joueur();
      const site = this.site();
      if (!player) return;
      untracked(() => {
        const platform = site === 'lichess' ? 'lichess' : 'chess.com';
        const p = this.library.profile();
        if (p?.platform === platform && p.username.toLowerCase() === player.toLowerCase()) return;
        // L'adresse l'emporte sur le dernier profil consulté.
        void this.library
          .restore()
          .then(() => this.library.open(platform, player))
          .catch(() => undefined);
      });
    });
  }

  protected analyseRecent(): void {
    void this.analysis.analyseMany(this.toAnalyse(), this.settings.level());
  }

  protected openGame(g: Game): void {
    void this.router.navigate(['/analyse', g.id]);
  }

  protected chooseRating(tc: TimeClass): void {
    this.chosen.set(tc);
  }

  private describe(c: HeatCell): string {
    return c.total ? `${c.title} : ${plural(c.total, 'partie')}, ${formatPercent(scoreOf(c))} des points` : `${c.title} : aucune partie`;
  }
}
