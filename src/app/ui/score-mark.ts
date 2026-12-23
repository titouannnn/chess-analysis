import { Component, input } from '@angular/core';
import type { Outcome } from '../core/models';

const TEXT: Record<Outcome, string> = { win: 'V', draw: 'N', loss: 'D' };
const LABEL: Record<Outcome, string> = { win: 'Victoire', draw: 'Nulle', loss: 'Défaite' };

/** Pastille de résultat : victoire, nulle ou défaite. */
@Component({
  selector: 'ca-score',
  template: `<span class="outcome" [class]="'outcome-' + outcome()" role="img" [attr.aria-label]="label[outcome()]" [title]="label[outcome()]">{{ text[outcome()] }}</span>`,
})
export class ScoreMark {
  readonly outcome = input.required<Outcome>();
  protected readonly text = TEXT;
  protected readonly label = LABEL;
}
