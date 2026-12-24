import { Component, computed, input, signal } from '@angular/core';
import { t } from '../core/i18n';
import { Bucket, scoreOf } from '../core/stats/stats';
import { formatPercent, plural } from './format';
import { hostWidth, niceTicks } from './measure';

const HEIGHT = 200;
const PAD = { top: 10, bottom: 38, left: 36 };
const GAP = 2;

/** Colonnes empilées victoires / nulles / défaites, une par période. */
@Component({
  selector: 'ca-column-chart',
  template: `
    @if (geometry(); as g) {
      <svg [attr.width]="width()" [attr.height]="height" role="img" [attr.aria-label]="summary()" (pointerleave)="active.set(null)">
        @for (t of g.ticks; track t.value) {
          <line class="grid" [attr.x1]="pad.left" [attr.x2]="width()" [attr.y1]="t.y" [attr.y2]="t.y" />
          <text class="tick" [attr.x]="pad.left - 8" [attr.y]="t.y" text-anchor="end" dominant-baseline="middle">{{ t.value }}</text>
        }
        @for (c of g.columns; track c.bucket.key; let i = $index) {
          <g [class.dim]="active() !== null && active() !== i">
            @for (r of c.rects; track r.key) {
              <path [attr.class]="r.key" [attr.d]="r.d" />
            }
          </g>
          @if (c.label) {
            <text class="tick" [attr.x]="c.x + c.w / 2" [attr.y]="height - 21" text-anchor="middle">{{ c.label }}</text>
          }
          @if (c.year) {
            <text class="tick year" [attr.x]="c.x + c.w / 2" [attr.y]="height - 5" text-anchor="middle">{{ c.year }}</text>
          }
          <rect class="hit" [attr.x]="c.slot" y="0" [attr.width]="g.slotWidth" [attr.height]="height" (pointerenter)="active.set(i)" (pointerdown)="active.set(i)" />
        }
      </svg>
      @if (hover(); as h) {
        <div class="tip" [style.left.px]="h.left">
          <strong>{{ h.title }}</strong>
          <span>{{ h.line }}</span>
        </div>
      }
    }
  `,
  styles: `
    :host {
      position: relative;
      display: block;
      height: 200px;
    }
    svg {
      display: block;
    }
    .grid {
      stroke: var(--border);
    }
    .tick {
      fill: var(--subtle);
      font-size: 12px;
      font-variant-numeric: tabular-nums;
    }
    .year {
      fill: var(--muted-foreground);
    }
    .win {
      fill: var(--win);
    }
    .draw {
      fill: var(--draw);
    }
    .loss {
      fill: var(--loss);
    }
    .dim {
      opacity: 0.45;
    }
    .hit {
      fill: transparent;
    }
    .tip {
      position: absolute;
      top: -8px;
      display: grid;
      padding: 6px 10px;
      transform: translateX(-50%);
      border-radius: var(--radius-s);
      background: var(--accent);
      box-shadow: var(--shadow);
      font-size: 13px;
      line-height: 1.35;
      text-align: center;
      white-space: nowrap;
      pointer-events: none;
    }
    .tip span {
      color: var(--muted-foreground);
      font-size: 12px;
    }
  `,
})
export class ColumnChart {
  readonly buckets = input.required<readonly Bucket[]>();

  protected readonly height = HEIGHT;
  protected readonly pad = PAD;
  protected readonly width = hostWidth();
  protected readonly active = signal<number | null>(null);

  protected readonly geometry = computed(() => {
    const data = this.buckets();
    const w = this.width();
    if (!data.length || w < 120) return null;
    const ticks = niceTicks(0, Math.max(4, ...data.map((b) => b.total)), 3);
    const hi = ticks[ticks.length - 1];
    const plot = HEIGHT - PAD.top - PAD.bottom;
    const y = (v: number) => PAD.top + (1 - v / hi) * plot;
    const slotWidth = (w - PAD.left) / data.length;
    const colWidth = Math.min(24, slotWidth * 0.68);
    const every = Math.ceil((data[0].label.length > 5 ? 56 : 38) / slotWidth);
    const columns = data.map((bucket, i) => {
      const slot = PAD.left + i * slotWidth;
      const x = slot + (slotWidth - colWidth) / 2;
      const parts = (['win', 'draw', 'loss'] as const).filter((k) => bucket[k] > 0);
      let sum = 0;
      const rects = parts.map((key, j) => {
        const bottom = y(sum) - (j ? GAP : 0);
        sum += bucket[key];
        const top = Math.min(y(sum), bottom - 1);
        return { key, d: column(x, top, colWidth, bottom - top, j === parts.length - 1 ? 4 : 0) };
      });
      // Seuls les mois portent l'année.
      const year = /\d{4}$/.exec(bucket.title)?.[0] ?? '';
      const newYear = i === 0 || +bucket.key % 12 === 0;
      return { bucket, slot, x, w: colWidth, rects, label: i % every === 0 ? bucket.label : '', year: newYear ? year : '' };
    });
    // Deux années trop proches se chevaucheraient.
    const firstJan = columns.findIndex((c, i) => i > 0 && c.year);
    if (firstJan > 0 && firstJan * slotWidth < 40) columns[0].year = '';
    return { ticks: ticks.map((value) => ({ value, y: y(value) })), columns, slotWidth };
  });

  protected readonly hover = computed(() => {
    const i = this.active();
    const g = this.geometry();
    const c = g && i !== null ? g.columns[i] : undefined;
    if (!c) return null;
    const b = c.bucket;
    return {
      title: `${b.title} · ${plural(b.total, 'game')}`,
      line: b.total ? t('{win} W, {draw} D, {loss} L · {score} of points', { win: b.win, draw: b.draw, loss: b.loss, score: formatPercent(scoreOf(b)) }) : t('No games'),
      left: Math.max(100, Math.min(this.width() - 100, c.x + c.w / 2)),
    };
  });

  protected readonly summary = computed(
    () => `${t('Number of games')}. ${this.buckets().map((b) => `${b.title}: ${b.total} (${b.win}, ${b.draw}, ${b.loss})`).join('; ')}`,
  );
}

/** Rectangle dont seul le sommet est arrondi. */
function column(x: number, y: number, w: number, h: number, radius: number): string {
  const r = Math.min(radius, h, w / 2);
  return `M${x} ${y + h}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h}Z`;
}
