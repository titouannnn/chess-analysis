import { Component, computed, input, output, signal } from '@angular/core';
import { t } from '../core/i18n';
import { Evaluation, MOVE_CLASSES, MoveReport, formatEval, winPercent } from '../core/engine/analysis';
import { hostWidth } from './measure';

/** Avantage au fil de la partie : la zone claire est celle des Blancs. */
@Component({
  selector: 'ca-eval-graph',
  template: `
    @if (geometry(); as g) {
      <svg
        [attr.width]="width()"
        [attr.height]="height()"
        role="slider"
        tabindex="0"
        [attr.aria-label]="t('Position in the game')"
        aria-valuemin="0"
        [attr.aria-valuemax]="evals().length - 1"
        [attr.aria-valuenow]="ply() ?? 0"
        [attr.aria-valuetext]="label(ply() ?? 0)"
        (pointermove)="hover.set(at($event))"
        (pointerleave)="hover.set(null)"
        (click)="select.emit(at($event))"
      >
        <rect class="black" [attr.width]="width()" [attr.height]="height()" />
        <path class="white" [attr.d]="g.area" />
        <line class="mid" x1="0" [attr.x2]="width()" [attr.y1]="height() / 2" [attr.y2]="height() / 2" />
        @if (ply() !== null) {
          <line class="current" [attr.x1]="g.x(ply()!)" [attr.x2]="g.x(ply()!)" y1="0" [attr.y2]="height()" />
        }
        @for (m of g.marks; track m.ply) {
          <circle [attr.class]="m.class" r="4" [attr.cx]="m.x" [attr.cy]="m.y" />
        }
        @if (hover(); as h) {
          <line class="cross" [attr.x1]="g.x(h)" [attr.x2]="g.x(h)" y1="0" [attr.y2]="height()" />
        }
      </svg>
      @if (hover() !== null) {
        <div class="tip" [style.left.px]="tipLeft(g.x(hover()!))">{{ label(hover()!) }}</div>
      }
    }
  `,
  styles: `
    :host {
      position: relative;
      display: block;
    }
    svg {
      display: block;
      cursor: pointer;
      border-radius: var(--radius-s);
      touch-action: pan-y;
    }
    .black {
      fill: var(--eval-black);
    }
    .white {
      fill: var(--eval-white);
      opacity: 0.88;
    }
    .mid {
      stroke: var(--subtle);
      opacity: 0.55;
    }
    .current {
      stroke: var(--series);
      stroke-width: 2;
    }
    .cross {
      stroke: var(--subtle);
    }
    circle {
      stroke: var(--card);
      stroke-width: 1.5;
    }
    .inaccuracy {
      fill: var(--q-inaccuracy);
    }
    .mistake {
      fill: var(--q-mistake);
    }
    .blunder {
      fill: var(--q-blunder);
    }
    .tip {
      position: absolute;
      bottom: calc(100% + 6px);
      z-index: 5;
      padding: 4px 10px;
      transform: translateX(-50%);
      border-radius: 6px;
      background: var(--accent);
      box-shadow: var(--shadow);
      font-size: 13px;
      white-space: nowrap;
      pointer-events: none;
    }
  `,
})
export class EvalGraph {
  protected readonly t = t;
  readonly evals = input.required<readonly Evaluation[]>();
  readonly reports = input<readonly MoveReport[]>([]);
  readonly sans = input<readonly string[]>([]);
  readonly ply = input<number | null>(null);
  readonly height = input(88);
  readonly select = output<number>();

  protected readonly width = hostWidth();
  protected readonly hover = signal<number | null>(null);

  protected readonly geometry = computed(() => {
    const evals = this.evals();
    const w = this.width();
    const h = this.height();
    if (evals.length < 2 || w < 40) return null;
    const x = (i: number) => (i / (evals.length - 1)) * w;
    const y = (e: Evaluation) => h * (1 - winPercent(e) / 100);
    const line = evals.map((e, i) => `L${x(i).toFixed(1)} ${y(e).toFixed(1)}`).join('');
    const marks = this.reports()
      .map((r, i) => ({ ply: i + 1, class: r.class, x: x(i + 1), y: Math.max(5, Math.min(h - 5, y(evals[i + 1]))) }))
      .filter((m) => m.class === 'blunder' || m.class === 'mistake' || m.class === 'inaccuracy');
    return { x, area: `M0 ${h}${line}L${w} ${h}Z`, marks };
  });

  protected at(e: MouseEvent): number {
    const n = this.evals().length - 1;
    return Math.max(0, Math.min(n, Math.round((e.offsetX / this.width()) * n)));
  }

  protected tipLeft(x: number): number {
    return Math.max(70, Math.min(this.width() - 70, x));
  }

  protected label(i: number): string {
    const evaluation = formatEval(this.evals()[i]);
    if (i === 0) return `${t('Start')} · ${evaluation}`;
    const report = this.reports()[i - 1];
    const san = this.sans()[i - 1] ?? '';
    const cls = report && MOVE_CLASSES[report.class].glyph ? ` · ${MOVE_CLASSES[report.class].label}` : '';
    return `${Math.ceil(i / 2)}${i % 2 ? '.' : '…'} ${san} · ${evaluation}${cls}`;
  }
}
