import { Component, computed, inject, model } from '@angular/core';
import { Router } from '@angular/router';
import { HlmCommandImports } from '@spartan-ng/helm/command';
import { t } from './core/i18n';
import { familyName, openingTag } from './core/chess/openings';
import { LibraryStore } from './core/library.store';
import { openingStats } from './core/stats/stats';
import { formatDate, plural } from './ui/format';

/** Recherche globale (Ctrl K) : pages, ouvertures jouées, adversaires. */
@Component({
  selector: 'ca-palette',
  imports: [HlmCommandImports],
  template: `
    <hlm-command-dialog [title]="t('Search')" [description]="t('A page, an opening, an opponent…')" [state]="open() ? 'open' : 'closed'" (stateChange)="open.set($event === 'open')">
      <hlm-command>
        <hlm-command-input [placeholder]="t('A page, an opening, an opponent…')" />
        <hlm-command-list>
          <div *hlmCommandEmptyState hlmCommandEmpty>{{ t('Nothing by that name.') }}</div>
          <hlm-command-group>
            <hlm-command-group-label>{{ t(t(t('Pages'))) }}</hlm-command-group-label>
            @for (p of pages; track p.path) {
              <button hlm-command-item [value]="t(p.label)" (selected)="go([p.path])">{{ t(p.label) }}</button>
            }
          </hlm-command-group>
          @if (openings().length) {
            <hlm-command-group>
              <hlm-command-group-label>{{ t('Your openings') }}</hlm-command-group-label>
              @for (o of openings(); track o.name) {
                <button hlm-command-item [value]="o.label + ' ' + o.name" (selected)="go(['/openings', o.tag])">
                  <span class="flex-1 text-left">{{ o.label }}</span><span class="num text-muted-foreground">{{ o.count }}</span>
                </button>
              }
            </hlm-command-group>
            <hlm-command-group>
              <hlm-command-group-label>{{ t('Latest games') }}</hlm-command-group-label>
              @for (g of games(); track g.id) {
                <button hlm-command-item [value]="g.name + ' ' + g.id" (selected)="go(['/analysis', g.id])">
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
  protected readonly t = t;
  readonly open = model(false);
  private readonly library = inject(LibraryStore);
  private readonly router = inject(Router);

  protected readonly pages = [
    { path: '/dashboard', label: 'Dashboard' },
    { path: '/games', label: 'Games' },
    { path: '/openings', label: 'Openings' },
    { path: '/analysis', label: 'Analysis' },
    { path: '/puzzles', label: t(t('Puzzles')) },
    { path: '/lab', label: 'Lab' },
    { path: '/', label: 'Switch player' },
  ];
  protected readonly openings = computed(() =>
    openingStats(this.library.games())
      .filter((o) => o.name !== 'Unknown')
      .slice(0, 60)
      .map((o) => ({ name: o.name, label: familyName(o.name), tag: openingTag(o.name), count: plural(o.total, 'game') })),
  );
  protected readonly games = computed(() =>
    this.library.games().slice(0, 80).map((g) => ({ id: g.id, name: g.opponent, detail: `${familyName(g.opening)}, ${formatDate(g.date)}` })),
  );

  protected go(commands: string[]): void {
    this.open.set(false);
    void this.router.navigate(commands);
  }
}
