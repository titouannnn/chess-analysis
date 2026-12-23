import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { AnalysisService } from './core/engine/analysis.service';
import { LibraryStore } from './core/library.store';
import { SettingsStore, Theme } from './core/settings.store';
import { plural } from './ui/format';
import { Icon, IconName } from './ui/icon';

const NEXT_THEME: Record<Theme, Theme> = { system: 'light', light: 'dark', dark: 'system' };
const THEME_LABEL: Record<Theme, string> = { system: 'Thème du système', light: 'Thème clair', dark: 'Thème sombre' };
const THEME_ICON: Record<Theme, IconName> = { system: 'auto', light: 'sun', dark: 'moon' };

@Component({
  selector: 'ca-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  protected readonly library = inject(LibraryStore);
  protected readonly settings = inject(SettingsStore);
  protected readonly analysis = inject(AnalysisService);
  private readonly router = inject(Router);

  protected readonly nav: { path: string; label: string; short: string; icon: IconName }[] = [
    { path: '/tableau-de-bord', label: 'Tableau de bord', short: 'Bilan', icon: 'chart' },
    { path: '/parties', label: 'Parties', short: 'Parties', icon: 'list' },
    { path: '/ouvertures', label: 'Ouvertures', short: 'Ouvertures', icon: 'tree' },
    { path: '/analyse', label: 'Analyse', short: 'Analyse', icon: 'cpu' },
    { path: '/puzzles', label: 'Puzzles', short: 'Puzzles', icon: 'puzzle' },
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

  protected readonly themeLabel = computed(() => THEME_LABEL[this.settings.theme()]);
  protected readonly themeIcon = computed(() => THEME_ICON[this.settings.theme()]);
  protected readonly dismissed = signal(false);
  protected readonly plural = plural;

  constructor() {
    void this.library.restore().catch(() => undefined);
  }

  protected cycleTheme(): void {
    this.settings.set({ theme: NEXT_THEME[this.settings.theme()] });
  }

  protected toggleNotation(): void {
    this.settings.set({ notation: this.settings.notation() === 'fr' ? 'en' : 'fr' });
  }
}
