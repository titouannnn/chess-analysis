import { Component, input } from '@angular/core';
import type { Outcome } from '../core/models';

const TEXT: Record<Outcome, string> = { win: '1', draw: '½', loss: '0' };
const LABEL: Record<Outcome, string> = { win: 'Victoire', draw: 'Nulle', loss: 'Défaite' };

/** Le résultat comme sur une grille de tournoi : 1, ½ ou 0. */
@Component({
  selector: 'ca-score',
  template: `<span class="num grid size-6 place-items-center text-[13px] font-extrabold" [class]="outcome()" role="img" [attr.aria-label]="label[outcome()]" [title]="label[outcome()]">{{ text[outcome()] }}</span>`,
  styles: `
    .win {
      background: var(--win);
      color: var(--background);
    }
    .draw {
      background: linear-gradient(135deg, var(--win) 50%, var(--secondary) 50%);
      color: transparent;
    }
    .loss {
      background: transparent;
      box-shadow: inset 0 0 0 2px var(--loss);
      color: var(--flag-text);
    }
  `,
})
export class ScoreMark {
  readonly outcome = input.required<Outcome>();
  protected readonly text = TEXT;
  protected readonly label = LABEL;
}
