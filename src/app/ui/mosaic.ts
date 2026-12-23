import { Component, ElementRef, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import type { Game } from '../core/models';
import { SettingsStore } from '../core/settings.store';
import { formatDate } from './format';
import { hostWidth } from './measure';

const OUTCOME = { win: 'Victoire', draw: 'Nulle', loss: 'Défaite' };

/**
 * Toutes les parties, une case chacune, de la plus ancienne à la plus récente (colonne par colonne).
 * Dessinée sur un canevas : des milliers de cases restent fluides.
 */
@Component({
  selector: 'ca-mosaic',
  host: { class: 'relative block' },
  template: `
    <canvas
      #canvas
      class="block w-full cursor-pointer"
      [style.height.px]="layout().height"
      role="img"
      [attr.aria-label]="games().length + ' parties, une case par partie. La liste complète est dans la page Parties.'"
      (pointermove)="hover.set(at($event))"
      (pointerleave)="hover.set(null)"
      (click)="open($event)"
    ></canvas>
    @if (tip(); as t) {
      <div class="pointer-events-none absolute z-10 bg-foreground px-3 py-1.5 text-[13px] whitespace-nowrap text-background" [style.left.px]="t.x" [style.top.px]="t.y" style="transform: translate(-50%, -100%)">
        <b>{{ t.title }}</b> {{ t.text }}
      </div>
    }
  `,
})
export class Mosaic {
  /** De la plus récente à la plus ancienne. */
  readonly games = input.required<readonly Game[]>();
  readonly maxHeight = input(168);
  readonly select = output<Game>();

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly settings = inject(SettingsStore);
  protected readonly width = hostWidth();
  protected readonly hover = signal<number | null>(null);

  protected readonly layout = computed(() => {
    const n = this.games().length;
    const w = this.width();
    if (!n || !w) return { cell: 0, rows: 0, height: 0 };
    // Le plus de rangées possible sans dépasser la hauteur, les colonnes remplissant toute la largeur.
    let best = { cell: Math.min(26, w / n), rows: 1 };
    for (let rows = 2; rows <= n; rows++) {
      const cell = Math.min(26, w / Math.ceil(n / rows));
      if (rows * cell > this.maxHeight()) break;
      best = { cell, rows };
    }
    return { ...best, height: Math.ceil(best.rows * best.cell) };
  });

  protected readonly tip = computed(() => {
    const i = this.hover();
    const g = i === null ? undefined : this.nth(i);
    if (!g || i === null) return null;
    const { cell, rows } = this.layout();
    const x = Math.floor(i / rows) * cell + cell / 2;
    return { x: Math.max(120, Math.min(this.width() - 120, x)), y: (i % rows) * cell - 6, title: OUTCOME[g.outcome], text: `contre ${g.opponent}, ${formatDate(g.date)}` };
  });

  constructor() {
    effect(() => {
      this.settings.dark();
      const games = this.games();
      const { cell, rows, height } = this.layout();
      const el = this.canvas().nativeElement;
      const active = this.hover();
      const w = this.width();
      if (!cell) return;
      const ratio = window.devicePixelRatio || 1;
      if (el.width !== w * ratio || el.height !== height * ratio) {
        el.width = w * ratio;
        el.height = height * ratio;
      }
      const ctx = el.getContext('2d')!;
      // La classe du thème est posée juste avant : les variables sont à jour au prochain rendu.
      requestAnimationFrame(() => {
        const css = getComputedStyle(document.documentElement);
        const color = { win: css.getPropertyValue('--win'), draw: css.getPropertyValue('--draw'), loss: css.getPropertyValue('--loss') };
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        ctx.clearRect(0, 0, w, height);
        const gap = cell > 7 ? 2 : 1;
        const edge = (k: number) => Math.round(k * cell);
        for (let i = 0; i < games.length; i++) {
          const g = games[games.length - 1 - i];
          const [col, row] = [Math.floor(i / rows), i % rows];
          const [x, y] = [edge(col), edge(row)];
          const [sx, sy] = [edge(col + 1) - x - gap, edge(row + 1) - y - gap];
          ctx.fillStyle = color[g.outcome];
          if (g.outcome === 'draw' && cell > 8) {
            // Une nulle, c'est une demi-case.
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + sx, y);
            ctx.lineTo(x, y + sy);
            ctx.fill();
          } else ctx.fillRect(x, y, sx, sy);
        }
        if (active !== null) {
          ctx.lineWidth = 2;
          ctx.strokeStyle = css.getPropertyValue('--foreground');
          ctx.strokeRect(Math.floor(active / rows) * cell - 1, (active % rows) * cell - 1, cell, cell);
        }
      });
    });
  }

  protected at(e: MouseEvent): number | null {
    const { cell, rows } = this.layout();
    if (!cell) return null;
    const i = Math.floor(e.offsetX / cell) * rows + Math.floor(e.offsetY / cell);
    return i >= 0 && i < this.games().length ? i : null;
  }

  protected open(e: MouseEvent): void {
    const i = this.at(e);
    const g = i === null ? undefined : this.nth(i);
    if (g) this.select.emit(g);
  }

  private nth(i: number): Game | undefined {
    const g = this.games();
    return g[g.length - 1 - i];
  }
}
