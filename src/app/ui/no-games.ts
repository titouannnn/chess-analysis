import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HlmButton } from '@spartan-ng/helm/button';
import { LibraryStore } from '../core/library.store';

/** État vide partagé : aucun joueur chargé, ou filtres trop étroits. */
@Component({
  selector: 'ca-no-games',
  imports: [RouterLink, HlmButton],
  host: { class: 'block' },
  template: `
    <div class="mt-10 grid max-w-xl justify-items-start gap-4 bg-secondary p-8 sm:p-12">
      @if (library.sync() && !library.games().length) {
        <h2>Vos parties arrivent…</h2>
      } @else if (library.games().length) {
        <h2>Aucune partie avec ces filtres</h2>
        <p class="text-muted-foreground">Élargissez la période ou la cadence.</p>
        <button hlmBtn type="button" (click)="library.resetFilters()">Tout reprendre</button>
      } @else {
        <h2>L'échiquier est vide</h2>
        <p class="text-muted-foreground">Entrez votre pseudo Chess.com ou Lichess pour importer vos parties.</p>
        <a hlmBtn size="lg" routerLink="/">Importer mes parties</a>
      }
    </div>
  `,
})
export class NoGames {
  protected readonly library = inject(LibraryStore);
}
