import { Component, computed, input, signal } from '@angular/core';
import type { RatingPoint } from '../core/stats/stats';
import { formatDateLong, formatNumber } from './format';
import { hostWidth, niceTicks } from './measure';

const HEIGHT = 260;
const PAD = { top: 16, right: 52, bottom: 26, left: 44 };
const MONTH = new Intl.DateTimeFormat('fr-FR', { month: 'short' });
const DAY = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' });

/** Évolution d'un classement dans le temps. */
@Component({
  selector: 'ca-line-chart',
  template: `
    @if (geometry(); as g) {
      <svg
        [attr.width]="width()"
        [attr.height]="height"
        tabindex="0"
        role="img"
        [attr.aria-label]="summary()"
        (pointermove)="onPointer($event)"
        (pointerdown)="onPointer($event)"
        (pointerleave)="active.set(null)"
        (blur)="active.set(null)"
        (keydown)="onKey($event)"
      >
        @for (t of g.yTicks; track t.value) {
          <line class="grid" [attr.x1]="pad.left" [attr.x2]="width() - pad.right" [attr.y1]="t.y" [attr.y2]="t.y" />
          <text class="tick" [attr.x]="pad.left - 8" [attr.y]="t.y" text-anchor="end" dominant-baseline="middle">{{ t.value }}</text>
        }
        @for (t of g.xTicks; track t.x) {
          <text class="tick" [attr.x]="t.x" [attr.y]="height - 6" text-anchor="middle">{{ t.label }}</text>
        }
        <path class="area" [attr.d]="g.area" />
        <path class="line" [attr.d]="g.line" />
        <circle class="dot" r="4.5" [attr.cx]="g.last.x" [attr.cy]="g.last.y" />
        @if (!hover()) {
          <text class="end" [attr.x]="g.last.x + 10" [attr.y]="g.last.y" dominant-baseline="middle">{{ g.last.rating }}</text>
        }
        @if (hover(); as h) {
          <line class="cross" [attr.x1]="h.x" [attr.x2]="h.x" [attr.y1]="pad.top" [attr.y2]="height - pad.bottom" />
          <circle class="dot" r="4.5" [attr.cx]="h.x" [attr.cy]="h.y" />
        }
      </svg>
      @if (hover(); as h) {
        <div class="tip" [style.left.px]="h.tip" aria-live="polite">
          <strong>{{ number(h.rating) }}</strong>
          <span>{{ date(h.date) }}</span>
        </div>
      }
    }
  `,
  styles: `
    :host {
      position: relative;
      display: block;
      height: 260px;
    }
    svg {
      display: block;
      touch-action: pan-y;
      border-radius: 6px;
    }
    .grid {
      stroke: var(--line);
    }
    .tick {
      fill: var(--text-3);
      font-size: 12px;
      font-variant-numeric: tabular-nums;
    }
    .line {
      fill: none;
      stroke: var(--series);
      stroke-width: 2;
      stroke-linejoin: round;
      stroke-linecap: round;
    }
    .area {
      fill: var(--series);
      opacity: 0.1;
    }
    .dot {
      fill: var(--series);
      stroke: var(--surface);
      stroke-width: 2;
    }
    .end {
      fill: var(--text);
      font-size: 14px;
      font-weight: 700;
    }
    .cross {
      stroke: var(--line-strong);
    }
    .tip {
      position: absolute;
      top: 0;
      display: grid;
      padding: 6px 10px;
      transform: translateX(-50%);
      border-radius: var(--radius-s);
      background: var(--surface-3);
      box-shadow: var(--shadow);
      line-height: 1.3;
      text-align: center;
      white-space: nowrap;
      pointer-events: none;
    }
    .tip span {
      color: var(--text-2);
      font-size: 12px;
    }
  `,
})
export class LineChart {
  readonly points = input.required<readonly RatingPoint[]>();

  protected readonly height = HEIGHT;
  protected readonly pad = PAD;
  protected readonly date = formatDateLong;
  protected readonly number = formatNumber;
  protected readonly width = hostWidth();
  protected readonly active = signal<number | null>(null);

  protected readonly geometry = computed(() => {
    const pts = this.points();
    const w = this.width();
    if (pts.length === 0 || w < 120) return null;
    const t0 = pts[0].date;
    const t1 = pts[pts.length - 1].date;
    const values = pts.map((p) => p.rating);
    const ticks = niceTicks(Math.min(...values) - 10, Math.max(...values) + 10, 4);
    const [lo, hi] = [ticks[0], ticks[ticks.length - 1]];
    const x = (t: number) => (t1 === t0 ? w - PAD.right : PAD.left + ((t - t0) / (t1 - t0)) * (w - PAD.left - PAD.right));
    const y = (v: number) => PAD.top + (1 - (v - lo) / (hi - lo)) * (HEIGHT - PAD.top - PAD.bottom);
    const coords = pts.map((p) => ({ ...p, x: x(p.date), y: y(p.rating) }));
    const line = coords.map((c, i) => `${i ? 'L' : 'M'}${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join('');
    const base = HEIGHT - PAD.bottom;
    return {
      coords,
      line,
      area: `${line}L${coords[coords.length - 1].x.toFixed(1)} ${base}L${coords[0].x.toFixed(1)} ${base}Z`,
      last: coords[coords.length - 1],
      yTicks: ticks.map((value) => ({ value, y: y(value) })),
      xTicks: timeTicks(t0, t1, Math.max(2, Math.floor(w / 110))).map((t) => ({ x: x(t.at), label: t.label })),
    };
  });

  protected readonly hover = computed(() => {
    const g = this.geometry();
    const i = this.active();
    const p = g && i !== null ? g.coords[i] : undefined;
    return p ? { ...p, tip: Math.max(64, Math.min(this.width() - 64, p.x)) } : null;
  });

  protected readonly summary = computed(() => {
    const p = this.points();
    if (!p.length) return '';
    const v = p.map((x) => x.rating);
    return `Classement de ${p[0].rating} (${formatDateLong(p[0].date)}) à ${v[v.length - 1]} (${formatDateLong(p[p.length - 1].date)}). Minimum ${Math.min(...v)}, maximum ${Math.max(...v)}.`;
  });

  protected onPointer(e: PointerEvent): void {
    const g = this.geometry();
    if (!g) return;
    let lo = 0;
    let hi = g.coords.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (g.coords[mid].x < e.offsetX) lo = mid + 1;
      else hi = mid;
    }
    this.active.set(lo > 0 && e.offsetX - g.coords[lo - 1].x < g.coords[lo].x - e.offsetX ? lo - 1 : lo);
  }

  protected onKey(e: KeyboardEvent): void {
    const n = this.points().length;
    const step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!step) return;
    e.preventDefault();
    this.active.update((i) => Math.max(0, Math.min(n - 1, (i ?? n - 1) + step)));
  }
}

function timeTicks(t0: number, t1: number, count: number): { at: number; label: string }[] {
  const days = (t1 - t0) / 86_400_000;
  if (days < 1) return [{ at: t0, label: DAY.format(t0) }];
  const out: { at: number; label: string }[] = [];
  if (days <= 75) {
    const step = Math.max(1, Math.ceil(days / count));
    const d = new Date(t0);
    d.setHours(12, 0, 0, 0);
    for (; d.getTime() <= t1; d.setDate(d.getDate() + step)) if (d.getTime() >= t0) out.push({ at: d.getTime(), label: DAY.format(d) });
    return out;
  }
  const months = days / 30.4;
  const step = [1, 2, 3, 6, 12, 24].find((s) => months / s <= count) ?? 24;
  const start = new Date(t0);
  let k = Math.ceil((start.getFullYear() * 12 + start.getMonth() + 1) / step) * step;
  for (; ; k += step) {
    const d = new Date(Math.floor(k / 12), k % 12, 1);
    if (d.getTime() > t1) break;
    out.push({ at: d.getTime(), label: k % 12 === 0 ? String(d.getFullYear()) : MONTH.format(d) });
  }
  return out;
}
