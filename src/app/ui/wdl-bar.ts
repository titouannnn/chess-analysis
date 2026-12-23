import { Component, computed, input } from '@angular/core';
import type { Tally } from '../core/stats/stats';

/** Répartition victoires / nulles / défaites. */
@Component({
  selector: 'ca-wdl',
  template: `
    <div class="bar" role="img" [attr.aria-label]="description()" [title]="description()">
      @for (p of parts(); track p.key) {
        @if (p.count) {
          <i [class]="p.key" [style.flex-grow]="p.count"></i>
        }
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-width: 60px;
    }
    .bar {
      display: flex;
      gap: 2px;
      height: 8px;
    }
    i {
      flex: 1 1 0;
      min-width: 3px;
    }
    i:first-child {
      border-radius: 4px 0 0 4px;
    }
    i:last-child {
      border-radius: 0 4px 4px 0;
    }
    i:only-child {
      border-radius: 4px;
    }
    .win {
      background: var(--win);
    }
    .draw {
      background: var(--draw);
    }
    .loss {
      background: var(--loss);
    }
  `,
})
export class WdlBar {
  readonly tally = input.required<Tally>();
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
