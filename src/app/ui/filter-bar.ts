import { Component, computed, inject } from '@angular/core';
import { LibraryStore, PERIODS } from '../core/library.store';
import { Color, TIME_CLASSES, TIME_CLASS_LABELS, TimeClass } from '../core/models';
import { Segmented } from './segmented';

/** Filtres communs au tableau de bord, aux parties et aux ouvertures. */
@Component({
  selector: 'ca-filter-bar',
  imports: [Segmented],
  template: `
    <ca-segmented label="Période" [options]="periods" [value]="library.filters().period" (valueChange)="library.setFilters({ period: $event })" />
    <ca-segmented label="Cadence" [options]="timeClasses()" [value]="library.filters().timeClass" (valueChange)="library.setFilters({ timeClass: $event })" />
    <ca-segmented label="Couleur jouée" [options]="colors" [value]="library.filters().color" (valueChange)="library.setFilters({ color: $event })" />
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 20px;
    }
  `,
})
export class FilterBar {
  protected readonly library = inject(LibraryStore);
  protected readonly periods = PERIODS;
  protected readonly colors: { value: Color | 'all'; label: string }[] = [
    { value: 'all', label: 'Deux couleurs' },
    { value: 'white', label: 'Blancs' },
    { value: 'black', label: 'Noirs' },
  ];
  protected readonly timeClasses = computed<{ value: TimeClass | 'all'; label: string }[]>(() => [
    { value: 'all', label: 'Toutes' },
    ...TIME_CLASSES.filter((t) => this.library.timeClasses().has(t)).map((value) => ({ value, label: TIME_CLASS_LABELS[value] })),
  ]);
}
