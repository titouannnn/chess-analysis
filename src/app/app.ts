import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { HlmButton } from '@spartan-ng/helm/button';
import { filter, map } from 'rxjs';
import { AnalysisService } from './core/engine/analysis.service';
import { LibraryStore } from './core/library.store';
import { SettingsStore } from './core/settings.store';
import { Palette } from './palette';
import { PlayerMenu } from './player-menu';
import { plural } from './ui/format';
import { Icon, IconName } from './ui/icon';
import { Logo } from './ui/logo';

@Component({
  selector: 'ca-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, HlmButton, Icon, Logo, Palette, PlayerMenu],
  templateUrl: './app.html',
  styleUrl: './app.css',
  host: { '(window:keydown)': 'onKey($event)' },
})
export class App {
  protected readonly library = inject(LibraryStore);
  /** Applique le thème dès le démarrage. */
  protected readonly settings = inject(SettingsStore);
  protected readonly palette = signal(false);
  protected readonly analysis = inject(AnalysisService);
  private readonly router = inject(Router);

  protected readonly nav: { path: string; label: string; short: string; icon: IconName }[] = [
    { path: '/tableau-de-bord', label: 'Tableau de bord', short: 'Bilan', icon: 'chart' },
    { path: '/parties', label: 'Parties', short: 'Parties', icon: 'list' },
    { path: '/ouvertures', label: 'Ouvertures', short: 'Ouvertures', icon: 'tree' },
    { path: '/analyse', label: 'Analyse', short: 'Analyse', icon: 'cpu' },
    { path: '/puzzles', label: 'Puzzles', short: 'Puzzles', icon: 'puzzle' },
    { path: '/labo', label: 'Labo', short: 'Labo', icon: 'lab' },
  ];

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: null },
  );
  protected readonly isHome = computed(() => {
    const u = this.url();
    return u === null || u.split(/[?#]/)[0] === '/';
  });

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
