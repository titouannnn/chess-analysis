import { Component, computed, inject } from '@angular/core';
import { LibraryStore, PERIODS, Period } from '../core/library.store';
import { Color, TIME_CLASSES, TIME_CLASS_LABELS, TimeClass } from '../core/models';
import { formatNumber } from './format';
import { Choice, PhraseSelect } from './phrase-select';

/** Les filtres du site, sous forme de phrase : « 3 412 parties, en rapide, avec les Noirs, depuis un an ». */
@Component({
  selector: 'ca-filter-phrase',
  imports: [PhraseSelect],
  host: { class: 'block' },
  template: `
    <p class="text-[17px] leading-9 text-muted-foreground sm:text-[19px]">
      <span class="num font-bold text-foreground" aria-live="polite" data-testid="total">{{ count() }}</span>,
      <ca-phrase-select class="text-foreground" label="Cadence" [choices]="timeClasses()" [value]="library.filters().timeClass" (valueChange)="library.setFilters({ timeClass: $event })" />,
      <ca-phrase-select class="text-foreground" label="Couleur jouée" [choices]="colors" [value]="library.filters().color" (valueChange)="library.setFilters({ color: $event })" />,
      <ca-phrase-select class="text-foreground" label="Période" [choices]="periods" [value]="library.filters().period" (valueChange)="library.setFilters({ period: $event })" />
      @if (library.hasFilters()) {
        <button type="button" class="link ml-2 text-[15px]" (click)="library.resetFilters()">Tout reprendre</button>
      }
    </p>
  `,
})
export class FilterPhrase {
  protected readonly library = inject(LibraryStore);
  protected readonly periods: readonly Choice<Period>[] = PERIODS;
  protected readonly colors: Choice<Color | 'all'>[] = [
    { value: 'all', label: 'des deux couleurs' },
    { value: 'white', label: 'avec les Blancs' },
    { value: 'black', label: 'avec les Noirs' },
  ];
  protected readonly timeClasses = computed<Choice<TimeClass | 'all'>[]>(() => [
    { value: 'all', label: 'toutes cadences' },
    ...TIME_CLASSES.filter((t) => this.library.timeClasses().has(t)).map((value) => ({ value, label: `en ${TIME_CLASS_LABELS[value].toLowerCase()}` })),
  ]);
  protected readonly count = computed(() => {
    const n = this.library.filtered().length;
    return `${formatNumber(n)} ${n > 1 ? 'parties' : 'partie'}`;
  });
}
