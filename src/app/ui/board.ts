import { Component, DestroyRef, ElementRef, NO_ERRORS_SCHEMA, afterNextRender, computed, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import type { Api } from '@lichess-org/chessground/api';
import { Chessground } from '@lichess-org/chessground';
import type { DrawShape } from '@lichess-org/chessground/draw';
import type { Dests, Key } from '@lichess-org/chessground/types';
import { t } from '../core/i18n';
import { PROMOTIONS, boardInfo, isPromotion } from '../core/chess/position';
import type { Color } from '../core/models';
import { Pieces, SettingsStore } from '../core/settings.store';

export interface Arrow {
  uci: string;
  kind: 'best' | 'played' | 'hint' | 'alt';
}

const BRUSHES = {
  best: { key: 'best', color: '#2b8f79', opacity: 1, lineWidth: 11 },
  alt: { key: 'alt', color: '#2b8f79', opacity: 0.45, lineWidth: 7 },
  played: { key: 'played', color: '#d1513b', opacity: 1, lineWidth: 9 },
  hint: { key: 'hint', color: '#c98a1c', opacity: 0.95, lineWidth: 10 },
};

@Component({
  selector: 'ca-board',
  host: { '[class.passive]': 'movable() === null', '[class.geo]': "(pieces() ?? settings.pieces()) === 'geo'" },
  // <piece> est la balise de chessground.
  schemas: [NO_ERRORS_SCHEMA],
  template: `
    <div #host class="host"></div>
    @if (promotion(); as p) {
      <div class="veil" (click)="cancelPromotion()">
        <div class="picker" role="dialog" [attr.aria-label]="t('Choose the promotion')" [style.left.%]="p.left" [class.from-bottom]="p.bottom">
          @for (r of promotions; track r.value) {
            <button type="button" class="cg-wrap" [attr.aria-label]="r.label" (click)="promote(r.value); $event.stopPropagation()">
              <piece [class]="r.role + ' ' + p.color"></piece>
            </button>
          }
        </div>
      </div>
    }
  `,
  styles: `
    :host {
      position: relative;
      display: block;
      aspect-ratio: 1;
      touch-action: manipulation;
    }
    .host {
      position: absolute;
      inset: 0;
    }
    .veil {
      position: absolute;
      inset: 0;
      z-index: 20;
      background: rgb(15 16 26 / 0.45);
    }
    .picker {
      position: absolute;
      top: 0;
      display: flex;
      flex-direction: column;
      width: 12.5%;
      background: var(--popover);
    }
    .picker.from-bottom {
      top: auto;
      bottom: 0;
      flex-direction: column-reverse;
    }
    .picker button {
      position: relative;
      width: 100%;
      height: auto;
      aspect-ratio: 1;
      padding: 0;
      border: 0;
      background: transparent;
    }
    .picker button:hover {
      background: var(--primary);
    }
    .picker piece {
      width: 100%;
      height: 100%;
    }
  `,
})
export class Board {
  protected readonly t = t;
  readonly fen = input.required<string>();
  readonly orientation = input<Color>('white');
  readonly lastMove = input<string | null>(null);
  /** Camp que l'on peut jouer ; null rend l'échiquier passif. */
  readonly movable = input<Color | 'both' | null>(null);
  readonly arrows = input<readonly Arrow[]>([]);
  readonly coordinates = input(true);
  /** Jeu imposé ; sinon, celui des préférences. */
  readonly pieces = input<Pieces>();
  readonly played = output<string>();

  protected readonly settings = inject(SettingsStore);
  protected readonly promotions = PROMOTIONS;
  protected readonly promotion = signal<{ from: string; to: string; color: Color; left: number; bottom: boolean } | null>(null);
  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host');
  private readonly info = computed(() => boardInfo(this.fen()));
  private readonly api = signal<Api | null>(null);

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const el = this.host().nativeElement;
      const api = Chessground(el, {
        coordinates: this.coordinates(),
        animation: { enabled: !matchMedia('(prefers-reduced-motion: reduce)').matches, duration: 180 },
        highlight: { lastMove: true, check: true },
        premovable: { enabled: false },
        draggable: { showGhost: true },
        movable: { free: false, showDests: true, events: { after: (from, to) => this.onMove(from, to) } },
        drawable: { enabled: true, brushes: { green: b('green', '#2b8f79'), red: b('red', '#d1513b'), blue: b('blue', '#3d6fb8'), yellow: b('yellow', '#c98a1c'), ...BRUSHES } },
      });
      this.api.set(api);
      destroyRef.onDestroy(() => api.destroy());
    });

    effect(() => {
      const api = this.api();
      if (!api) return;
      const { turn, check, dests } = this.info();
      const movable = this.movable();
      const last = this.lastMove();
      api.set({
        fen: this.fen(),
        orientation: this.orientation(),
        turnColor: turn,
        check,
        lastMove: last ? [last.slice(0, 2) as Key, last.slice(2, 4) as Key] : undefined,
        // Pas de `viewOnly` : chessground ne branche la souris qu'à la création, l'échiquier resterait figé.
        movable: { color: movable ?? undefined, dests: movable ? (dests as Dests) : new Map() },
      });
      if (!movable) api.selectSquare(null);
      untracked(() => this.promotion.set(null));
    });

    effect(() => {
      const shapes: DrawShape[] = this.arrows().map((a) => ({ orig: a.uci.slice(0, 2) as Key, dest: a.uci.slice(2, 4) as Key, brush: a.kind }));
      this.api()?.setAutoShapes(shapes);
    });
  }

  /** Remet la position affichée quand un coup joué n'est pas retenu. */
  reset(): void {
    const { turn, dests } = this.info();
    const last = this.lastMove();
    this.api()?.set({
      fen: this.fen(),
      turnColor: turn,
      lastMove: last ? [last.slice(0, 2) as Key, last.slice(2, 4) as Key] : undefined,
      movable: { dests: dests as Dests },
    });
  }

  protected promote(char: string): void {
    const p = this.promotion();
    if (!p) return;
    this.promotion.set(null);
    this.played.emit(p.from + p.to + char);
  }

  protected cancelPromotion(): void {
    this.promotion.set(null);
    this.reset();
  }

  private onMove(from: string, to: string): void {
    if (!isPromotion(this.fen(), from, to)) {
      this.played.emit(from + to);
      return;
    }
    const file = to.charCodeAt(0) - 97;
    const color: Color = to[1] === '8' ? 'white' : 'black';
    const white = this.orientation() === 'white';
    this.promotion.set({ from, to, color, left: (white ? file : 7 - file) * 12.5, bottom: color !== this.orientation() });
  }
}

const b = (key: string, color: string) => ({ key, color, opacity: 0.9, lineWidth: 10 });
