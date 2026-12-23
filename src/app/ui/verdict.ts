import { Component, computed, input } from '@angular/core';
import { HlmTooltip } from '@spartan-ng/helm/tooltip';
import { VERDICT_LABELS, Verdict } from '../core/stats/verdict';

/** Annotation d'échecs (!!, !, =, ?, ??, ∞) appliquée à un résultat. */
@Component({
  selector: 'ca-verdict',
  imports: [HlmTooltip],
  host: { class: 'inline-flex' },
  template: `<span class="display leading-none" [hlmTooltip]="label()" tabindex="0" role="img" [attr.aria-label]="label()" [style.color]="color()" [style.font-size.px]="size()">{{ value() }}</span>`,
})
export class VerdictMark {
  readonly value = input.required<Verdict>();
  readonly size = input(20);
  protected readonly label = computed(() => VERDICT_LABELS[this.value()]);
  protected readonly color = computed(() => {
    const v = this.value();
    return v.includes('?') ? 'var(--flag-text)' : v.includes('!') ? 'var(--q-best)' : 'var(--muted-foreground)';
  });
}
