import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HlmButton } from '@spartan-ng/helm/button';
import { t } from '../core/i18n';
import { LibraryStore } from '../core/library.store';

/** État vide partagé : aucun joueur chargé, ou filtres trop étroits. */
@Component({
  selector: 'ca-no-games',
  imports: [RouterLink, HlmButton],
  template: `
    @if (library.sync() && !library.games().length) {
      <div class="empty"><strong>{{ t('Importing games…') }}</strong></div>
    } @else if (library.games().length) {
      <div class="empty">
        <strong>{{ t('No games with these filters') }}</strong>
        <p>{{ t('Widen the period or the time control.') }}</p>
        <button type="button" hlmBtn variant="secondary" (click)="library.resetFilters()">{{ t('Clear filters') }}</button>
      </div>
    } @else {
      <div class="empty">
        <strong>{{ t('No player loaded') }}</strong>
        <p>{{ t('Enter your Chess.com or Lichess username to import your games.') }}</p>
        <a hlmBtn routerLink="/">{{ t('Import my games') }}</a>
      </div>
    }
  `,
})
export class NoGames {
  protected readonly t = t;
  protected readonly library = inject(LibraryStore);
}
