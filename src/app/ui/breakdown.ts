import { Component, computed, inject, input } from '@angular/core';
import { HlmTableImports } from '@spartan-ng/helm/table';
import { t } from '../core/i18n';
import { LibraryStore } from '../core/library.store';
import type { Game } from '../core/models';
import { DIMENSIONS, MEASURES, crosstab } from '../core/stats/cube';
import { tally } from '../core/stats/stats';
import { summarize } from '../core/stats/verdict';
import { formatNumber, formatPercent } from './format';
import { VerdictMark } from './verdict';
import { WdlBar } from './wdl-bar';

/** Résultats détaillés selon un critère du Labo. */
@Component({
  selector: 'ca-breakdown',
  imports: [HlmTableImports, WdlBar, VerdictMark],
  host: { class: 'block min-w-0' },
  template: `
    @if (title()) {
      <h3 class="mb-1">{{ title() }}</h3>
    }
    <div hlmTableContainer>
      <table hlmTable>
        <thead hlmTHead>
          <tr hlmTr>
            <th hlmTh><span class="sr-only">{{ t('Criterion') }}</span></th>
            <th hlmTh class="text-right">{{ t('Games') }}</th>
            <th hlmTh class="text-right">{{ t('Score') }}</th>
            <th hlmTh class="hidden text-right sm:table-cell">{{ t('Expected') }}</th>
            <th hlmTh><span class="sr-only">{{ t(t(t('Verdict'))) }}</span></th>
            <th hlmTh class="w-[34%]"><span class="sr-only">{{ t('Breakdown') }}</span></th>
          </tr>
        </thead>
        <tbody hlmTBody>
          @for (r of rows(); track r.label) {
            <tr hlmTr>
              <td hlmTd class="font-semibold whitespace-normal">{{ r.label }}</td>
              <td hlmTd class="num text-right">{{ number(r.n) }}</td>
              <td hlmTd class="num text-right font-bold">{{ percent(r.score) }}</td>
              <td hlmTd class="num hidden text-right text-muted-foreground sm:table-cell">{{ percent(r.score - r.delta) }}</td>
              <td hlmTd class="text-center"><ca-verdict [value]="r.verdict" /></td>
              <td hlmTd><ca-wdl [tally]="r.tally" /></td>
            </tr>
          } @empty {
            <tr hlmTr><td hlmTd colspan="6" class="text-muted-foreground">{{ t('Nothing to show for these games.') }}</td></tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export class Breakdown {
  protected readonly t = t;
  readonly games = input.required<readonly Game[]>();
  readonly by = input.required<string>();
  readonly title = input('');
  readonly min = input(1);

  private readonly library = inject(LibraryStore);
  protected readonly number = formatNumber;
  protected readonly percent = formatPercent;
  protected readonly rows = computed(() => {
    const dim = DIMENSIONS.find((d) => d.key === this.by())!;
    return crosstab(this.games(), MEASURES[0], dim, null, this.min(), { sessions: this.library.sessions() }).rows.map((r) => ({
      label: r.slot.label,
      tally: tally(r.games),
      ...summarize(r.games),
    }));
  });
}
