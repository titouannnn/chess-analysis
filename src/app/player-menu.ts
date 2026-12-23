import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HlmDropdownMenuImports } from '@spartan-ng/helm/dropdown-menu';
import { LibraryStore } from './core/library.store';
import { Notation, Pieces, SettingsStore, Theme } from './core/settings.store';

/** Joueur affiché, changement de joueur et préférences. */
@Component({
  selector: 'ca-player-menu',
  imports: [RouterLink, HlmDropdownMenuImports],
  host: { class: 'min-w-0 flex-1' },
  template: `
    <button type="button" class="trigger" [hlmDropdownMenuTrigger]="menu" side="top" align="start">
      @if (library.profile()?.avatar; as avatar) {
        <img [src]="avatar" width="34" height="34" alt="" />
      } @else {
        <span class="initial" aria-hidden="true">{{ library.profile()?.username?.[0] ?? '?' }}</span>
      }
      <span class="min-w-0 flex-1">
        <strong class="block truncate leading-tight font-semibold">{{ library.profile()?.username ?? 'Aucun joueur' }}</strong>
        <span class="block truncate text-[12.5px] text-muted-foreground">Préférences</span>
      </span>
    </button>
  <ng-template #menu>
    <div hlmDropdownMenu class="w-64">
      @if (library.profile() && !library.isDemo()) {
        <button hlmDropdownMenuItem [disabled]="library.sync() !== null" (triggered)="library.refresh()">Récupérer les nouvelles parties</button>
      }
      <a hlmDropdownMenuItem class="no-underline! text-foreground!" routerLink="/">{{ library.profile() ? 'Changer de joueur' : 'Importer mes parties' }}</a>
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
  styles: `
    .trigger {
      display: flex;
      width: 100%;
      align-items: center;
      gap: 10px;
      min-width: 0;
      padding: 6px 8px;
      border-radius: var(--radius-s);
      text-align: left;
    }
    .trigger:hover {
      background: var(--secondary);
    }
    img,
    .initial {
      flex: none;
      width: 34px;
      height: 34px;
      border-radius: 9px;
    }
    .initial {
      display: grid;
      place-items: center;
      background: var(--brand-soft);
      color: var(--brand);
      font-weight: 700;
      text-transform: uppercase;
    }
  `,
})
export class PlayerMenu {
  protected readonly library = inject(LibraryStore);
  protected readonly settings = inject(SettingsStore);

  protected readonly preferences = computed(() => {
    const { theme, pieces, notation } = { theme: this.settings.theme(), pieces: this.settings.pieces(), notation: this.settings.notation() };
    const option = (label: string, patch: { theme?: Theme; pieces?: Pieces; notation?: Notation }, checked: boolean) => ({ label, patch, checked });
    return [
      {
        title: 'Thème',
        options: [
          option('Comme le système', { theme: 'system' }, theme === 'system'),
          option('Clair', { theme: 'light' }, theme === 'light'),
          option('Sombre', { theme: 'dark' }, theme === 'dark'),
        ],
      },
      { title: 'Pièces', options: [option('Classiques', { pieces: 'classic' }, pieces === 'classic'), option('Géométriques', { pieces: 'geo' }, pieces === 'geo')] },
      { title: 'Notation', options: [option('Française (Cf3)', { notation: 'fr' }, notation === 'fr'), option('Anglaise (Nf3)', { notation: 'en' }, notation === 'en')] },
    ];
  });
}
