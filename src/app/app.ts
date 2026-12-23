import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideX } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { filter, map } from 'rxjs';
import { AnalysisService } from './core/engine/analysis.service';
import { LibraryStore } from './core/library.store';
import { SettingsStore } from './core/settings.store';
import { Palette } from './palette';
import { PlayerMenu } from './player-menu';
import { plural } from './ui/format';
import { King } from './ui/king';

/** Les six pages occupent les cases b à g ; a mène à l'accueil, h au joueur. */
const PAGES = [
  { path: '/tableau-de-bord', label: 'Bilan', file: 'b' },
  { path: '/parties', label: 'Parties', file: 'c' },
  { path: '/ouvertures', label: 'Ouvertures', file: 'd' },
  { path: '/analyse', label: 'Analyse', file: 'e' },
  { path: '/puzzles', label: 'Puzzles', file: 'f' },
  { path: '/labo', label: 'Labo', file: 'g' },
];

@Component({
  selector: 'ca-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, HlmButton, NgIcon, King, Palette, PlayerMenu],
  providers: [provideIcons({ lucideX })],
  templateUrl: './app.html',
  styleUrl: './app.css',
  host: { '(window:keydown)': 'onKey($event)' },
})
export class App {
  protected readonly library = inject(LibraryStore);
  protected readonly settings = inject(SettingsStore);
  protected readonly analysis = inject(AnalysisService);
  private readonly router = inject(Router);

  protected readonly pages = PAGES;
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects.split(/[?#]/)[0]),
    ),
    { initialValue: null },
  );
  protected readonly isHome = computed(() => this.url() === null || this.url() === '/');
  protected readonly active = computed(() => PAGES.findIndex((p) => this.url()?.startsWith(p.path)));
  protected readonly palette = signal(false);
  protected readonly plural = plural;

  constructor() {
    void this.library.restore().catch(() => undefined);
  }

  protected onKey(e: KeyboardEvent): void {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      this.palette.set(true);
    }
  }
}
