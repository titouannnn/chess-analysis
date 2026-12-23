import { Component, computed, effect, inject, input, linkedSignal, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmCard } from '@spartan-ng/helm/card';
import { HlmNativeSelectImports } from '@spartan-ng/helm/native-select';
import { HlmTableImports } from '@spartan-ng/helm/table';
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
const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
/** « les points marqués » → « Points marqués » */
const bare = (s: string): string => capital(s.replace(/^(les |le |la |l')/, ''));

/** Questions toutes prêtes, pour donner des idées. */
const IDEAS = [
  { label: 'Quelles ouvertures me réussissent vraiment ?', mesure: 'ecart', par: 'ouverture', puis: '', min: '20' },
  { label: 'À quelle heure je joue le mieux ?', mesure: 'points', par: 'heure', puis: '', min: '20' },
  { label: 'Est-ce que je joue trop longtemps ?', mesure: 'ecart', par: 'seance', puis: '', min: '10' },
  { label: 'Dans quelles ouvertures je manque de temps ?', mesure: 'pendule', par: 'ouverture', puis: '', min: '20' },
  { label: 'Roquer, ça change quoi ?', mesure: 'points', par: 'roque', puis: 'roqueadv', min: '5' },
  { label: 'Chaque ouverture, Blancs contre Noirs', mesure: 'points', par: 'ouverture', puis: 'couleur', min: '20' },
  { label: 'Est-ce que je progresse, cadence par cadence ?', mesure: 'performance', par: 'annee', puis: 'cadence', min: '5' },
];

/** N'importe quelle mesure, croisée avec n'importe quel critère. */
@Component({
  selector: 'ca-labo',
  imports: [RouterLink, HlmButton, HlmCard, HlmNativeSelectImports, HlmTableImports, FilterBar, NoGames, ScoreMark],
  templateUrl: './labo.html',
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
export class Labo {
  /* L'adresse porte la question : on peut la garder ou la partager. */
  readonly mesure = input<string>();
  readonly par = input<string>();
  readonly puis = input<string>();
  readonly min = input<string>();

  protected readonly library = inject(LibraryStore);
  private readonly router = inject(Router);

  protected readonly measureKey = linkedSignal(() => (MEASURES.some((m) => m.key === this.mesure()) ? this.mesure()! : 'points'));
  protected readonly byKey = linkedSignal(() => (DIMENSIONS.some((d) => d.key === this.par()) ? this.par()! : 'ouverture'));
  protected readonly thenKey = linkedSignal(() => (DIMENSIONS.some((d) => d.key === this.puis()) ? this.puis()! : ''));
  protected readonly minKey = linkedSignal(() => (/^\d{1,3}$/.test(this.min() ?? '') ? this.min()! : '10'));

  protected readonly ideas = IDEAS;
  private readonly dimensions: Choice[] = DIMENSIONS.map((d) => ({ value: d.key, label: capital(d.label), group: d.group }));
  protected readonly fields = computed(() => [
    { label: 'Mesure', value: this.measureKey, groups: grouped(MEASURES.map((m) => ({ value: m.key, label: bare(m.label) }))) },
    { label: 'Par', value: this.byKey, groups: grouped(this.dimensions) },
    { label: 'Puis par', value: this.thenKey, groups: grouped([{ value: '', label: 'Rien d’autre' }, ...this.dimensions.filter((d) => d.value !== this.byKey())]) },
    { label: 'À partir de', value: this.minKey, groups: grouped(['1', '5', '10', '20', '50'].map((v) => ({ value: v, label: v === '1' ? '1 partie' : `${v} parties` }))) },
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
    const elo = measure.key === 'performance' || measure.key === 'adversaire';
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
      const queryParams = { mesure: this.measureKey(), par: this.byKey(), puis: this.thenKey() || null, min: this.minKey() };
      untracked(() => {
        this.opened.set(null);
        this.limit.set(30);
        void this.router.navigate(['/labo'], { queryParams, replaceUrl: true });
      });
    });
  }

  protected ask(i: (typeof IDEAS)[number]): void {
    this.measureKey.set(i.mesure);
    this.byKey.set(i.par);
    this.thenKey.set(i.puis);
    this.minKey.set(i.min);
  }

  protected toggle(key: string): void {
    this.opened.update((k) => (k === key ? null : key));
  }

  private show(v: number | null, m: Measure): string {
    if (v === null) return '–';
    if (m.format === 'percent') return formatPercent(v);
    if (m.format === 'signed') return signed(v);
    return m.format === 'decimal' ? v.toFixed(1).replace('.', ',') : formatNumber(Math.round(v));
  }

  private tint(c: CubeCell, m: Measure, lo: number, hi: number): { bg: string; fg: string } {
    if (c.value === null) return { bg: 'transparent', fg: 'var(--muted-foreground)' };
    if (m.key === 'ecart') return diffColor(c.value, c.games.length);
    if (m.key === 'points') return diffColor(c.value - 50, c.games.length);
    const level = hi > lo ? Math.round(((c.value - lo) / (hi - lo)) * 4) : 1;
    return { bg: `var(--heat-${level})`, fg: `var(--heat-fg-${level})` };
  }
}
