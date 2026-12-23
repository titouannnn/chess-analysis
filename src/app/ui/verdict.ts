import { Component, computed, input } from '@angular/core';
import { HlmTooltip } from '@spartan-ng/helm/tooltip';
import { VERDICT_LABELS, Verdict } from '../core/stats/verdict';

/** Résultat face à l'attendu, noté comme un coup d'échecs : !!, !, =, ?, ??, ou ∞ faute de parties. */
@Component({
  selector: 'ca-verdict',
  imports: [HlmTooltip],
  host: { class: 'inline-flex' },
  template: `<span class="mark" [class]="tone()" [class.lg]="large()" [hlmTooltip]="label()" tabindex="0" role="img" [attr.aria-label]="label()">{{ value() }}</span>`,
  styles: `
    .mark {
      display: inline-grid;
      place-items: center;
      min-width: 30px;
      height: 24px;
      padding: 0 6px;
      border-radius: 7px;
      background: var(--secondary);
      color: var(--muted-foreground);
      font-size: 14px;
      font-weight: 800;
      line-height: 1;
    }
    .lg {
      min-width: 52px;
      height: 44px;
      border-radius: 12px;
      font-size: 25px;
    }
    .good {
      background: var(--win-soft);
      color: var(--win-text);
    }
    .bad {
      background: var(--loss-soft);
      color: var(--loss-text);
    }
  `,
})
export class VerdictMark {
  readonly value = input.required<Verdict>();
  readonly large = input(false);
  protected readonly label = computed(() => VERDICT_LABELS[this.value()]);
  protected readonly tone = computed(() => (this.value().includes('?') ? 'bad' : this.value().includes('!') ? 'good' : ''));
}
