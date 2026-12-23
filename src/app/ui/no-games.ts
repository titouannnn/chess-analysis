import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HlmButton } from '@spartan-ng/helm/button';
import { LibraryStore } from '../core/library.store';

/** État vide partagé : aucun joueur chargé, ou filtres trop étroits. */
@Component({
  selector: 'ca-no-games',
  imports: [RouterLink, HlmButton],
  template: `
    @if (library.sync() && !library.games().length) {
      <div class="empty"><strong>Import des parties…</strong></div>
    } @else if (library.games().length) {
      <div class="empty">
        <strong>Aucune partie avec ces filtres</strong>
        <p>Élargissez la période ou la cadence.</p>
        <button type="button" hlmBtn variant="secondary" (click)="library.resetFilters()">Effacer les filtres</button>
      </div>
    } @else {
      <div class="empty">
        <strong>Aucun joueur chargé</strong>
        <p>Entrez votre pseudo Chess.com ou Lichess pour importer vos parties.</p>
        <a hlmBtn routerLink="/">Importer mes parties</a>
      </div>
    }
  `,
})
export class NoGames {
  protected readonly library = inject(LibraryStore);
}
