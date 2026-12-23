import { Component, input, model } from '@angular/core';

export interface Option<T> {
  value: T;
  label: string;
  disabled?: boolean;
}

/** Choix exclusif compact ; chaque option est un bouton bascule. */
@Component({
  selector: 'ca-segmented',
  template: `
    <div role="group" [attr.aria-label]="label()">
      @for (o of options(); track o.value) {
        <button type="button" [attr.aria-pressed]="o.value === value()" [disabled]="o.disabled" (click)="value.set(o.value)">{{ o.label }}</button>
      }
    </div>
  `,
  styles: `
    :host {
      display: inline-block;
      max-width: 100%;
    }
    div {
      display: flex;
      gap: 2px;
      padding: 3px;
      overflow-x: auto;
      scrollbar-width: none;
      border-radius: var(--radius-s);
      background: var(--segmented-bg, var(--surface));
    }
    button {
      flex: 1 0 auto;
      min-height: 34px;
      padding: 0 12px;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--text-2);
      font-size: 14px;
      font-weight: 500;
      white-space: nowrap;
    }
    button:hover:not(:disabled) {
      color: var(--text);
    }
    button[aria-pressed='true'] {
      background: var(--surface-3);
      color: var(--text);
      font-weight: 600;
    }
    button:focus-visible {
      outline-offset: -2px;
    }
    button:disabled {
      opacity: 0.4;
    }
  `,
})
export class Segmented<T> {
  readonly label = input.required<string>();
  readonly options = input.required<readonly Option<T>[]>();
  readonly value = model.required<T>();
}
