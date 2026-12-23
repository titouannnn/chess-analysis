import { Component, computed, input } from '@angular/core';
import type { Tally } from '../core/stats/stats';

/** Victoires (encre), nulles (gris), défaites (rouge). */
@Component({
  selector: 'ca-wdl',
  host: { class: 'block min-w-14' },
  template: `
    <div class="flex gap-0.5" [style.height.px]="size()" role="img" [attr.aria-label]="description()" [title]="description()">
      @for (p of parts(); track p.key) {
        @if (p.count) {
          <i class="min-w-0.5" [style.flex]="p.count + ' 1 0'" [style.background]="'var(--' + p.key + ')'"></i>
        }
      }
    </div>
  `,
})
export class WdlBar {
  readonly tally = input.required<Tally>();
  readonly size = input(10);
  protected readonly parts = computed(() => {
    const t = this.tally();
    return (['win', 'draw', 'loss'] as const).map((key) => ({ key, count: t[key] }));
  });
  protected readonly description = computed(() => {
    const { win, draw, loss } = this.tally();
    const s = (n: number) => (n > 1 ? 's' : '');
    return `${win} victoire${s(win)}, ${draw} nulle${s(draw)}, ${loss} défaite${s(loss)}`;
  });
}
