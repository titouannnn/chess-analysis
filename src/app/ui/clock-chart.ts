import { Component, computed, input } from '@angular/core';
import type { Game } from '../core/models';
import { clockProfile } from '../core/stats/opening-report';
import { formatPercent } from './format';

/** Temps restant, vous et l'adversaire, aux mêmes coups. */
@Component({
  selector: 'ca-clock-chart',
  host: { class: 'block' },
  template: `
    @if (rows().length) {
      <p class="mb-4 text-[15px]">{{ sentence() }}</p>
      <ul class="grid gap-3">
        @for (r of rows(); track r.move) {
          <li class="grid grid-cols-[72px_1fr] items-center gap-3">
            <span class="text-sm text-muted-foreground">Coup {{ r.move }}</span>
            <span class="grid gap-1">
              <span class="flex items-center gap-2"><i class="h-2.5 rounded-r bg-(--series)" [style.width.%]="r.mine * 0.86"></i><b class="num text-[13px]">{{ percent(r.mine) }}</b><span class="sr-only">pour vous</span></span>
              <span class="flex items-center gap-2"><i class="h-2.5 rounded-r bg-draw" [style.width.%]="r.theirs * 0.86"></i><span class="num text-[13px] text-muted-foreground">{{ percent(r.theirs) }}</span><span class="sr-only">pour l'adversaire</span></span>
            </span>
          </li>
        }
      </ul>
      <p class="mt-4 flex gap-5 text-sm text-muted-foreground">
        <span class="flex items-center gap-2"><i class="size-2.5 rounded-sm bg-(--series)"></i>Vous</span><span class="flex items-center gap-2"><i class="size-2.5 rounded-sm bg-draw"></i>Adversaire</span>
      </p>
    } @else {
      <p class="text-muted-foreground">Aucune pendule enregistrée sur ces parties.</p>
    }
  `,
})
export class ClockChart {
  readonly games = input.required<readonly Game[]>();
  protected readonly percent = formatPercent;
  protected readonly rows = computed(() => clockProfile(this.games()));
  protected readonly sentence = computed(() => {
    const r = this.rows().find((x) => x.move === 20) ?? this.rows().at(-1)!;
    return `Au ${r.move}e coup, il vous reste ${formatPercent(r.mine)} de votre temps, contre ${formatPercent(r.theirs)} à votre adversaire.`;
  });
}
