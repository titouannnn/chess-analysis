import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LibraryStore } from '../core/library.store';

/** État vide partagé : aucun joueur chargé, ou filtres trop étroits. */
@Component({
  selector: 'ca-no-games',
  imports: [RouterLink],
  template: `
    @if (library.sync() && !library.games().length) {
      <div class="empty"><strong>Import des parties…</strong></div>
    } @else if (library.games().length) {
      <div class="empty">
        <strong>Aucune partie avec ces filtres</strong>
        <p>Élargissez la période ou la cadence.</p>
        <button type="button" class="btn" (click)="library.resetFilters()">Effacer les filtres</button>
      </div>
    } @else {
      <div class="empty">
        <strong>Aucun joueur chargé</strong>
        <p>Entrez votre pseudo Chess.com ou Lichess pour importer vos parties.</p>
        <a class="btn btn-primary" routerLink="/">Importer mes parties</a>
      </div>
    }
  `,
})
export class NoGames {
  protected readonly library = inject(LibraryStore);
}
