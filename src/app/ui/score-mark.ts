import { Component, input } from '@angular/core';
import { labels } from '../core/i18n';
import { OUTCOME_LABELS, Outcome } from '../core/models';

/** Initiale du résultat. */
export const OUTCOME_LETTERS: Record<Outcome, string> = labels({ win: 'W', draw: 'D', loss: 'L' });

/** Pastille de résultat : victoire, nulle ou défaite. */
@Component({
  selector: 'ca-score',
  template: `<span class="outcome" [class]="'outcome-' + outcome()" role="img" [attr.aria-label]="label[outcome()]" [title]="label[outcome()]">{{ text[outcome()] }}</span>`,
})
export class ScoreMark {
  readonly outcome = input.required<Outcome>();
  protected readonly text = OUTCOME_LETTERS;
  protected readonly label = OUTCOME_LABELS;
}
