import { Component, input, model } from '@angular/core';
import { HlmToggleGroupImports } from '@spartan-ng/helm/toggle-group';

export interface Option<T> {
  value: T;
  label: string;
  disabled?: boolean;
}

/** Choix exclusif compact, sur la base du Toggle Group de shadcn. */
@Component({
  selector: 'ca-segmented',
  imports: [HlmToggleGroupImports],
  host: { class: 'inline-block max-w-full' },
  template: `
    <div hlmToggleGroup type="single" [nullable]="false" [value]="value()" (valueChange)="pick($event)" [attr.aria-label]="label()" class="box">
      @for (o of options(); track o.value) {
        <button hlmToggleGroupItem type="button" class="item" [value]="o.value" [disabled]="o.disabled ?? false">{{ o.label }}</button>
      }
    </div>
  `,
  styles: `
    .box {
      max-width: 100%;
      padding: 3px;
      gap: 2px;
      overflow-x: auto;
      scrollbar-width: none;
      border-radius: var(--radius);
      background: var(--segmented-bg, var(--card));
    }
    .item {
      flex: 1 0 auto;
      height: 34px;
      padding: 0 12px;
      border-radius: calc(var(--radius) - 3px) !important;
      color: var(--muted-foreground);
    }
    .item[data-state='on'] {
      background: var(--accent);
      color: var(--foreground);
      font-weight: 600;
    }
    .item:focus-visible {
      outline-offset: -2px;
    }
  `,
})
export class Segmented<T> {
  readonly label = input.required<string>();
  readonly options = input.required<readonly Option<T>[]>();
  readonly value = model.required<T>();

  protected pick(v: unknown): void {
    if (v !== null && v !== undefined) this.value.set(v as T);
  }
}
