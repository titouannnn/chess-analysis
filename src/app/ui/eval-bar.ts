import { Component, computed, input } from '@angular/core';
import { t } from '../core/i18n';
import { Score, formatEval, winPercent } from '../core/engine/analysis';
import type { Color } from '../core/models';

@Component({
  selector: 'ca-eval-bar',
  template: `
    <div class="bar" [class.flipped]="orientation() === 'black'" role="img" [attr.aria-label]="t('Evaluation: {score}', { score: text() })">
      <i [style.height.%]="white()"></i>
      <span [class.on-white]="white() >= 50">{{ text() }}</span>
    </div>
  `,
  styles: `
    :host {
      display: block;
      width: 28px;
    }
    .bar {
      position: relative;
      height: 100%;
      overflow: hidden;
      border-radius: 4px;
      background: var(--eval-black);
      box-shadow: inset 0 0 0 1px var(--border);
    }
    i {
      position: absolute;
      inset: auto 0 0;
      background: var(--eval-white);
      transition: height 0.3s ease-out;
    }
    .flipped i {
      inset: 0 0 auto;
    }
    span {
      position: absolute;
      inset: 5px 0 auto;
      color: #f3eae2;
      font-size: 11px;
      font-weight: 700;
      line-height: 1;
      text-align: center;
    }
    /* Le score s'affiche du côté du camp qui a l'avantage. */
    .on-white {
      inset: auto 0 5px;
      color: #21222f;
    }
    .flipped span {
      inset: auto 0 5px;
    }
    .flipped .on-white {
      inset: 5px 0 auto;
    }
    /* Barre trop étroite pour le texte : le score est donné dans le panneau. */
    @media (max-width: 900px) {
      span {
        display: none;
      }
    }
  `,
})
export class EvalBar {
  protected readonly t = t;
  readonly score = input<Score | null | undefined>(null);
  readonly orientation = input<Color>('white');
  protected readonly white = computed(() => {
    const s = this.score();
    return s ? winPercent(s) : 50;
  });
  protected readonly text = computed(() => formatEval(this.score()));
}
