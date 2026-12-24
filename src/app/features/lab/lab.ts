import { Component, computed, effect, inject, input, linkedSignal, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCard } from '@spartan-ng/helm/card';
import { HlmNativeSelectImports } from '@spartan-ng/helm/native-select';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { decimal, t } from '../../core/i18n';
import { LibraryStore } from '../../core/library.store';
import { CubeCell, DIMENSIONS, MEASURES, Measure, crosstab } from '../../core/stats/cube';
import { FilterBar } from '../../ui/filter-bar';
import { formatDate, formatNumber, formatPercent, plural, signed } from '../../ui/format';
import { NoGames } from '../../ui/no-games';
import { diffColor } from '../../ui/repertoire-tree';
import { ScoreMark } from '../../ui/score-mark';

interface Choice {
  value: string;
  label: string;
  group?: string;
}

const grouped = (choices: readonly Choice[]) => [...new Set(choices.map((c) => c.group ?? ''))].map((name) => ({ name, choices: choices.filter((c) => (c.group ?? '') === name) }));

/** Questions toutes prêtes, pour donner des idées. */
const IDEAS = [
  { label: 'Which openings really work for me?', measure: 'gap', by: 'opening', then: '', min: '20' },
  { label: 'What time of day do I play best?', measure: 'points', by: 'hour', then: '', min: '20' },
  { label: 'Do I play for too long?', measure: 'gap', by: 'session', then: '', min: '10' },
  { label: 'In which openings do I run short of time?', measure: 'clock', by: 'opening', then: '', min: '20' },
  { label: 'Does castling change anything?', measure: 'points', by: 'castling', then: 'oppcastling', min: '5' },
  { label: 'Every opening, White against Black', measure: 'points', by: 'opening', then: 'color', min: '20' },
  { label: 'Am I improving, by time control?', measure: 'performance', by: 'year', then: 'timecontrol', min: '5' },
];

/** N'importe quelle mesure, croisée avec n'importe quel critère. */
@Component({
  selector: 'ca-lab',
  imports: [RouterLink, HlmButton, HlmCard, HlmNativeSelectImports, HlmTableImports, FilterBar, NoGames, ScoreMark],
  templateUrl: './lab.html',
  styles: `
    .ask {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 14px;
    }
    .hint,
    .ideas {
      grid-column: 1 / -1;
    }
    .ideas {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .ideas button {
      min-height: 32px;
      white-space: normal;
      text-align: left;
    }
    .ideas button:hover {
      background: var(--accent);
      color: var(--foreground);
    }
    @media (max-width: 760px) {
      .ask {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
  `,
})
export class Lab {
  protected readonly t = t;
  /* L'adresse porte la question : on peut la garder ou la partager. */
  readonly measureParam = input<string>(undefined, { alias: 'measure' });
  readonly by = input<string>();
  readonly then = input<string>();
  readonly min = input<string>();

  protected readonly library = inject(LibraryStore);
  private readonly router = inject(Router);

  protected readonly measureKey = linkedSignal(() => (MEASURES.some((m) => m.key === this.measureParam()) ? this.measureParam()! : 'points'));
  protected readonly byKey = linkedSignal(() => (DIMENSIONS.some((d) => d.key === this.by()) ? this.by()! : 'opening'));
  protected readonly thenKey = linkedSignal(() => (DIMENSIONS.some((d) => d.key === this.then()) ? this.then()! : ''));
  protected readonly minKey = linkedSignal(() => (/^\d{1,3}$/.test(this.min() ?? '') ? this.min()! : '10'));

  protected readonly ideas = IDEAS;
  private readonly dimensions = computed<Choice[]>(() => DIMENSIONS.map((d) => ({ value: d.key, label: t(d.label), group: t(d.group) })));
  protected readonly fields = computed(() => [
    { label: t('Measure'), value: this.measureKey, groups: grouped(MEASURES.map((m) => ({ value: m.key, label: t(m.label) }))) },
    { label: t('By'), value: this.byKey, groups: grouped(this.dimensions()) },
    { label: t('Then by'), value: this.thenKey, groups: grouped([{ value: '', label: t('Nothing else') }, ...this.dimensions().filter((d) => d.value !== this.byKey())]) },
    { label: t('At least'), value: this.minKey, groups: grouped(['1', '5', '10', '20', '50'].map((v) => ({ value: v, label: plural(+v, 'game') }))) },
  ]);

  protected readonly measure = computed(() => MEASURES.find((m) => m.key === this.measureKey())!);
  private readonly table = computed(() =>
    crosstab(
      this.library.filtered(),
      this.measure(),
      DIMENSIONS.find((d) => d.key === this.byKey())!,
      DIMENSIONS.find((d) => d.key === this.thenKey() && d.key !== this.byKey()) ?? null,
      +this.minKey(),
      { sessions: this.library.sessions() },
    ),
  );
  protected readonly columns = computed(() => this.table().columns);
  protected readonly hidden = computed(() => this.table().hidden);
  protected readonly limit = signal(30);
  protected readonly rows = computed(() => {
    const { rows } = this.table();
    const measure = this.measure();
    const values = rows.map((r) => Math.abs(r.value ?? 0));
    const cells = rows.flatMap((r) => r.cells.map((c) => c.value)).filter((v): v is number => v !== null);
    const [lo, hi] = [Math.min(...cells), Math.max(...cells)];
    // Un classement ou une performance ne part pas de zéro : on montre l'écart entre les lignes.
    const elo = measure.key === 'performance' || measure.key === 'opponent';
    const base = elo ? Math.min(...rows.map((r) => r.value ?? Infinity)) - 60 : 0;
    const top = measure.format === 'percent' ? Math.max(...values) : Math.max(...values, 1) - base;
    return rows.map((r) => ({
      ...r,
      text: this.show(r.value, measure),
      width: r.value === null ? 0 : (Math.abs(r.value - base) / (top || 1)) * 100,
      negative: (r.value ?? 0) < 0,
      count: r.games.length,
      cells: r.cells.map((c) => ({ ...c, text: this.show(c.value, measure), color: this.tint(c, measure, lo, hi) })),
    }));
  });
  protected readonly opened = signal<string | null>(null);

  protected readonly plural = plural;
  protected readonly date = formatDate;

  constructor() {
    effect(() => {
      const queryParams = { measure: this.measureKey(), by: this.byKey(), then: this.thenKey() || null, min: this.minKey() };
      untracked(() => {
        this.opened.set(null);
        this.limit.set(30);
        void this.router.navigate(['/lab'], { queryParams, replaceUrl: true });
      });
    });
  }

  protected ask(i: (typeof IDEAS)[number]): void {
    this.measureKey.set(i.measure);
    this.byKey.set(i.by);
    this.thenKey.set(i.then);
    this.minKey.set(i.min);
  }

  protected toggle(key: string): void {
    this.opened.update((k) => (k === key ? null : key));
  }

  private show(v: number | null, m: Measure): string {
    if (v === null) return '–';
    if (m.format === 'percent') return formatPercent(v);
    if (m.format === 'signed') return signed(v);
    return m.format === 'decimal' ? decimal(v) : formatNumber(Math.round(v));
  }

  private tint(c: CubeCell, m: Measure, lo: number, hi: number): { bg: string; fg: string } {
    if (c.value === null) return { bg: 'transparent', fg: 'var(--muted-foreground)' };
    if (m.key === 'gap') return diffColor(c.value, c.games.length);
    if (m.key === 'points') return diffColor(c.value - 50, c.games.length);
    const level = hi > lo ? Math.round(((c.value - lo) / (hi - lo)) * 4) : 1;
    return { bg: `var(--heat-${level})`, fg: `var(--heat-fg-${level})` };
  }
}
