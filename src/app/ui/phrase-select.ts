import { Component, input, model } from '@angular/core';

export interface Choice<T extends string = string> {
  value: T;
  label: string;
  group?: string;
}

/** Une liste déroulante qui se lit comme un mot de la phrase. */
@Component({
  selector: 'ca-phrase-select',
  host: { class: 'relative inline-block max-w-full align-baseline' },
  template: `
    <!-- Le texte visible donne sa largeur au mot ; la vraie liste est posée dessus. -->
    <span class="word" aria-hidden="true">{{ current() }}</span>
    <select class="absolute inset-0 w-full appearance-none opacity-0" [attr.aria-label]="label()" (change)="pick($event)">
      @for (g of groups(); track g) {
        @if (g) {
          <optgroup [label]="g">
            @for (c of choices(); track c.value) {
              @if (c.group === g) {
                <option [value]="c.value" [selected]="c.value === value()">{{ c.label }}</option>
              }
            }
          </optgroup>
        } @else {
          @for (c of choices(); track c.value) {
            @if (!c.group) {
              <option [value]="c.value" [selected]="c.value === value()">{{ c.label }}</option>
            }
          }
        }
      }
    </select>
  `,
  styles: `
    .word {
      border-bottom: 0.14em solid var(--flag);
      font-weight: 700;
    }
    .word::after {
      display: inline-block;
      width: 0.42em;
      height: 0.42em;
      margin-left: 0.3em;
      background: var(--flag);
      clip-path: polygon(0 20%, 100% 20%, 50% 90%);
      content: '';
    }
    :host(:hover) .word {
      background: var(--secondary);
    }
    :host(:focus-within) .word {
      outline: 2px solid var(--ring);
      outline-offset: 3px;
    }
    option,
    optgroup {
      background: var(--popover);
      color: var(--popover-foreground);
    }
  `,
})
export class PhraseSelect<T extends string> {
  readonly label = input.required<string>();
  readonly choices = input.required<readonly Choice<T>[]>();
  readonly value = model.required<T>();

  protected current(): string {
    return this.choices().find((c) => c.value === this.value())?.label ?? '';
  }

  protected groups(): (string | undefined)[] {
    return [...new Set(this.choices().map((c) => c.group))];
  }

  protected pick(e: Event): void {
    this.value.set((e.target as HTMLSelectElement).value as T);
  }
}
