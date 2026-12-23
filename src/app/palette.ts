import { Component, computed, inject, model } from '@angular/core';
import { Router } from '@angular/router';
import { HlmCommandImports } from '@spartan-ng/helm/command';
import { familyFr, openingFr, openingTag } from './core/chess/openings';
import { LibraryStore } from './core/library.store';
import { openingStats } from './core/stats/stats';
import { formatDate, plural } from './ui/format';

/** Recherche globale (Ctrl K) : pages, ouvertures jouées, adversaires. */
@Component({
  selector: 'ca-palette',
  imports: [HlmCommandImports],
  template: `
    <hlm-command-dialog [state]="open() ? 'open' : 'closed'" (stateChange)="open.set($event === 'open')">
      <hlm-command>
        <hlm-command-input placeholder="Une page, une ouverture, un adversaire…" />
        <hlm-command-list>
          <div *hlmCommandEmptyState hlmCommandEmpty>Rien de ce nom.</div>
          <hlm-command-group>
            <hlm-command-group-label>Pages</hlm-command-group-label>
            @for (p of pages; track p.path) {
              <button hlm-command-item [value]="p.label" (selected)="go([p.path])">{{ p.label }}</button>
            }
          </hlm-command-group>
          @if (openings().length) {
            <hlm-command-group>
              <hlm-command-group-label>Vos ouvertures</hlm-command-group-label>
              @for (o of openings(); track o.name) {
                <button hlm-command-item [value]="o.label + ' ' + o.name" (selected)="go(['/ouvertures', o.tag])">
                  <span class="flex-1 text-left">{{ o.label }}</span><span class="num text-muted-foreground">{{ o.count }}</span>
                </button>
              }
            </hlm-command-group>
            <hlm-command-group>
              <hlm-command-group-label>Dernières parties</hlm-command-group-label>
              @for (g of games(); track g.id) {
                <button hlm-command-item [value]="g.name + ' ' + g.id" (selected)="go(['/analyse', g.id])">
                  <span class="flex-1 text-left">{{ g.name }}</span><span class="text-muted-foreground">{{ g.detail }}</span>
                </button>
              }
            </hlm-command-group>
          }
        </hlm-command-list>
      </hlm-command>
    </hlm-command-dialog>
  `,
})
export class Palette {
  readonly open = model(false);
  private readonly library = inject(LibraryStore);
  private readonly router = inject(Router);

  protected readonly pages = [
    { path: '/tableau-de-bord', label: 'Tableau de bord' },
    { path: '/parties', label: 'Parties' },
    { path: '/ouvertures', label: 'Ouvertures' },
    { path: '/analyse', label: 'Analyse' },
    { path: '/puzzles', label: 'Puzzles' },
    { path: '/labo', label: 'Labo' },
    { path: '/', label: 'Changer de joueur' },
  ];
  protected readonly openings = computed(() =>
    openingStats(this.library.games())
      .filter((o) => o.name !== 'Unknown')
      .slice(0, 60)
      .map((o) => ({ name: o.name, label: familyFr(o.name), tag: openingTag(o.name), count: plural(o.total, 'partie') })),
  );
  protected readonly games = computed(() =>
    this.library.games().slice(0, 80).map((g) => ({ id: g.id, name: g.opponent, detail: `${openingFr(g.opening).split('\u00a0:')[0]}, ${formatDate(g.date)}` })),
  );

  protected go(commands: string[]): void {
    this.open.set(false);
    void this.router.navigate(commands);
  }
}
