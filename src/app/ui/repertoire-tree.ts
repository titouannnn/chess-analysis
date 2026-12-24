import { Component, computed, inject, input, output, signal } from '@angular/core';
import { t } from '../core/i18n';
import type { Game } from '../core/models';
import { SettingsStore } from '../core/settings.store';
import { TreeCell, repertoire } from '../core/stats/opening-report';
import { VERDICT_LABELS } from '../core/stats/verdict';
import { formatNumber, formatPercent, plural } from './format';
import { hostWidth } from './measure';

/** Teinte selon l'écart au score attendu ; neutre tant que l'échantillon est trop petit. */
export function diffColor(delta: number, n: number): { bg: string; fg: string } {
  const strength = n < 8 ? 0 : Math.abs(delta) < 3 ? 0 : Math.abs(delta) < 7 ? 1 : Math.abs(delta) < 14 ? 2 : 3;
  if (!strength) return { bg: 'var(--diff-0)', fg: 'var(--foreground)' };
  const side = delta > 0 ? 'p' : 'n';
  return { bg: `var(--diff-${strength}${side})`, fg: `var(--diff-fg-${strength})` };
}

/** Le répertoire en un coup d'œil : une colonne par demi-coup, hauteur = part des parties, teinte = résultat. */
@Component({
  selector: 'ca-repertoire-tree',
  host: { class: 'relative block' },
  template: `
    <div class="relative w-full" [style.height.px]="height()" (pointerleave)="active.set(null)">
      @for (c of cells(); track c.key) {
        <button
          type="button"
          class="absolute flex flex-col justify-start overflow-hidden rounded-[5px] text-left"
          [style]="c.style"
          [class.lit]="active()?.key === c.key"
          (pointerenter)="active.set(c)"
          (focus)="active.set(c)"
          (click)="pick.emit(c.cell.line)"
        >
          <span class="sr-only">{{ c.number }}</span>
          @if (c.px >= 15) {
            <span class="block shrink-0 truncate px-2 font-bold" [style.font-size.px]="c.font" [style.line-height.px]="c.px >= 26 ? 26 : c.px">{{ c.san }}</span>
          } @else {
            <span class="sr-only">{{ c.san }}</span>
          }
          @if (c.px >= 46) {
            <span class="num block truncate px-2 text-[12px] leading-4">{{ c.share }}</span>
          } @else {
            <span class="sr-only">{{ c.share }}</span>
          }
          <span class="sr-only">{{ t('games') }}. {{ c.verdict }}</span>
        </button>
      }
    </div>
    <p class="mt-3 min-h-6 text-[14px] text-muted-foreground" aria-live="polite">
      @if (active(); as a) {
        <b class="text-foreground">{{ a.path }}</b> {{ a.detail }}
      } @else {
        <span class="inline-flex flex-wrap items-center gap-x-5 gap-y-1">
          <span>{{ t('The taller the block, the more often it is played.') }}</span>
          <span class="inline-flex items-center gap-2"><i class="size-3 rounded-sm" style="background: var(--diff-3n)"></i>{{ t('below your level') }}</span>
          <span class="inline-flex items-center gap-2"><i class="size-3 rounded-sm" style="background: var(--diff-3p)"></i>{{ t('above it') }}</span>
        </span>
      }
    </p>
  `,
  styles: `
    button {
      transition: transform 0.1s;
    }
    .lit,
    button:hover {
      outline: 2px solid var(--foreground);
      outline-offset: -2px;
      z-index: 2;
    }
  `,
})
export class RepertoireTree {
  protected readonly t = t;
  readonly games = input.required<readonly Game[]>();
  readonly line = input<readonly string[]>([]);
  readonly depth = input(6);
  readonly height = input(480);
  readonly pick = output<string[]>();

  private readonly settings = inject(SettingsStore);
  private readonly width = hostWidth();
  protected readonly active = signal<{ key: string; path: string; detail: string; cell: TreeCell } | null>(null);

  protected readonly cells = computed(() => {
    const w = this.width();
    const h = this.height();
    // Sur un petit écran, moins de colonnes mais lisibles.
    const depth = Math.max(2, Math.min(this.depth(), Math.floor(w / 72)));
    const start = this.line().length;
    return repertoire(this.games(), this.line(), depth, 11 / h).map((cell) => {
      const px = cell.size * h - 2;
      const { bg, fg } = diffColor(cell.delta, cell.n);
      const ply = start + cell.depth;
      const san = this.settings.san(cell.san);
      return {
        cell,
        key: cell.line.join(' '),
        san,
        px,
        font: Math.min(17, Math.max(11, px * 0.62)),
        share: `${formatPercent(cell.score)} · ${formatNumber(cell.n)}`,
        style: `left:${(cell.depth / depth) * 100}%;width:calc(${100 / depth}% - 3px);top:${cell.from * h}px;height:${Math.max(3, px)}px;background:${bg};color:${fg}`,
        path: cell.line.map((s, i) => (i % 2 ? '' : `${i / 2 + 1}. `) + this.settings.san(s)).join(' '),
        detail: t('{games}, {score} of points, {expected} expected.', { games: plural(cell.n, 'game'), score: formatPercent(cell.score), expected: formatPercent(cell.score - cell.delta) }),
        number: `${Math.floor(ply / 2) + 1}${ply % 2 ? '…' : '.'}`,
        verdict: VERDICT_LABELS[cell.verdict],
      };
    });
  });
}
