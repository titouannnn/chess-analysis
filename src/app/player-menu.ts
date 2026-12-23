import { Component, computed, inject, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideChevronDown, lucideSearch } from '@ng-icons/lucide';
import { HlmDropdownMenuImports } from '@spartan-ng/helm/dropdown-menu';
import { LibraryStore } from './core/library.store';
import { Notation, Pieces, SettingsStore, Theme } from './core/settings.store';

/** Case h de la rangée : joueur, recherche et préférences. */
@Component({
  selector: 'ca-player-menu',
  imports: [RouterLink, HlmDropdownMenuImports, NgIcon],
  providers: [provideIcons({ lucideSearch, lucideChevronDown })],
  host: { class: 'contents' },
  template: `
    <button type="button" class="flex h-full min-w-0 flex-1 items-center gap-1.5 text-left outline-none" [hlmDropdownMenuTrigger]="menu" align="end">
      <span class="truncate">{{ library.profile()?.username ?? 'Joueur' }}</span>
      <ng-icon name="lucideChevronDown" size="18" aria-hidden="true" />
    </button>
  <ng-template #menu>
    <div hlmDropdownMenu class="w-64">
      <button hlmDropdownMenuItem (triggered)="search.emit()">
        <ng-icon name="lucideSearch" />Rechercher<span class="ms-auto text-muted-foreground">Ctrl K</span>
      </button>
      @if (library.profile() && !library.isDemo()) {
        <button hlmDropdownMenuItem [disabled]="library.sync() !== null" (triggered)="library.refresh()">Récupérer les nouvelles parties</button>
      }
      <a hlmDropdownMenuItem routerLink="/">{{ library.profile() ? 'Changer de joueur' : 'Importer mes parties' }}</a>
      <hlm-dropdown-menu-separator />
      @for (g of preferences(); track g.title) {
        <hlm-dropdown-menu-group>
          <hlm-dropdown-menu-label>{{ g.title }}</hlm-dropdown-menu-label>
          @for (o of g.options; track o.label) {
            <button hlmDropdownMenuRadio [checked]="o.checked" (triggered)="settings.set(o.patch)"><hlm-dropdown-menu-radio-indicator />{{ o.label }}</button>
          }
        </hlm-dropdown-menu-group>
      }
    </div>
  </ng-template>
  `,
})
export class PlayerMenu {
  protected readonly library = inject(LibraryStore);
  protected readonly settings = inject(SettingsStore);
  readonly search = output<void>();

  protected readonly preferences = computed(() => {
    const { theme, pieces, notation } = { theme: this.settings.theme(), pieces: this.settings.pieces(), notation: this.settings.notation() };
    const option = (label: string, patch: { theme?: Theme; pieces?: Pieces; notation?: Notation }, checked: boolean) => ({ label, patch, checked });
    return [
      {
        title: 'Thème',
        options: [
          option('Comme le système', { theme: 'system' }, theme === 'system'),
          option('Case blanche', { theme: 'light' }, theme === 'light'),
          option('Case verte', { theme: 'dark' }, theme === 'dark'),
        ],
      },
      { title: 'Pièces', options: [option('Classiques', { pieces: 'classic' }, pieces === 'classic'), option('Géométriques', { pieces: 'geo' }, pieces === 'geo')] },
      { title: 'Notation', options: [option('Française (Cf3)', { notation: 'fr' }, notation === 'fr'), option('Anglaise (Nf3)', { notation: 'en' }, notation === 'en')] },
    ];
  });
}
