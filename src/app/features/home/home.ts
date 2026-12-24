import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmInput } from '@spartan-ng/helm/input';
import { t } from '../../core/i18n';
import { INITIAL_FEN, playSans } from '../../core/chess/position';
import { ImportError, isAbort } from '../../core/data/http';
import { Evaluation } from '../../core/engine/analysis';
import { LibraryStore } from '../../core/library.store';
import { Platform, Profile } from '../../core/models';
import { SettingsStore } from '../../core/settings.store';
import { Board } from '../../ui/board';
import { Logo } from '../../ui/logo';
import { EvalBar } from '../../ui/eval-bar';
import { EvalGraph } from '../../ui/eval-graph';
import { formatNumber, plural } from '../../ui/format';
import { Icon } from '../../ui/icon';
import { Segmented } from '../../ui/segmented';
import { OPERA_CP, OPERA_SANS } from './opera';

const USERNAME = /^[\w-]{2,30}$/;
const MOVES = playSans(OPERA_SANS);
const EVALS: Evaluation[] = [
  ...OPERA_CP.map((cp) => ({ cp, depth: 16 })),
  { mate: 2, depth: 16 },
  { mate: 1, depth: 16 },
  { mate: 1, depth: 16 },
  { over: 'white', depth: 0 },
];

@Component({
  selector: 'ca-home',
  imports: [FormsModule, RouterLink, HlmButton, HlmInput, Segmented, Board, EvalBar, EvalGraph, Icon, Logo],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home {
  protected readonly t = t;
  protected readonly library = inject(LibraryStore);
  protected readonly settings = inject(SettingsStore);
  private readonly router = inject(Router);

  protected readonly platforms = [
    { value: 'chess.com' as Platform, label: 'Chess.com' },
    { value: 'lichess' as Platform, label: 'Lichess' },
  ];
  protected readonly languages = [
    { value: 'en' as const, label: 'English' },
    { value: 'fr' as const, label: 'Français' },
  ];
  protected readonly platform = signal<Platform>('chess.com');
  protected readonly username = signal('');
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly plural = plural;
  protected readonly number = formatNumber;

  /* Partie de démonstration, rejouée en boucle jusqu'à ce que le visiteur prenne la main. */
  protected readonly evals = EVALS;
  protected readonly sans = computed(() => OPERA_SANS.map((s) => this.settings.san(s)));
  protected readonly ply = signal(18);
  protected readonly fen = computed(() => (this.ply() ? MOVES[this.ply() - 1].fen : INITIAL_FEN));
  protected readonly last = computed(() => (this.ply() ? MOVES[this.ply() - 1].uci : null));
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor() {
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      let rest = 0;
      this.timer = setInterval(() => {
        if (document.hidden) return;
        if (this.ply() < MOVES.length) this.ply.update((p) => p + 1);
        else if (++rest > 3) {
          rest = 0;
          this.ply.set(0);
        }
      }, 1400);
    }
    inject(DestroyRef).onDestroy(() => clearInterval(this.timer));
  }

  protected goTo(ply: number): void {
    clearInterval(this.timer);
    this.ply.set(ply);
  }

  /** Accepte aussi l'adresse d'un profil collée telle quelle. */
  protected onInput(value: string): void {
    this.error.set('');
    const url = /(chess\.com\/(?:[a-z]{2}\/)?member|lichess\.org\/@)\/([\w-]+)/i.exec(value);
    if (url) {
      this.platform.set(url[1].startsWith('lichess') ? 'lichess' : 'chess.com');
      value = url[2];
    }
    this.username.set(value);
  }

  protected async submit(): Promise<void> {
    const name = this.username().trim();
    if (!name) return this.error.set(t('Enter your username.'));
    if (!USERNAME.test(name)) return this.error.set(t('A username only has letters, digits, hyphens and underscores.'));
    await this.start(() => this.library.open(this.platform(), name));
  }

  protected openProfile(p: Profile): Promise<void> {
    return this.start(() => this.library.open(p.platform, p.username));
  }

  protected openDemo(): Promise<void> {
    return this.start(() => this.library.openDemo());
  }

  protected cancel(): void {
    this.library.cancel();
    this.loading.set(false);
  }

  private async start(action: () => Promise<void>): Promise<void> {
    if (this.loading()) return;
    this.loading.set(true);
    this.error.set('');
    try {
      await action();
      await this.router.navigate(['/dashboard']);
    } catch (e) {
      this.library.error.set(null);
      if (isAbort(e)) return;
      const site = this.platform() === 'lichess' ? 'Lichess' : 'Chess.com';
      if (e instanceof ImportError) {
        this.error.set(e.code === 'not-found' ? t('No player “{name}” on {site}. Check the spelling or switch sites.', { name: this.username().trim(), site }) : e.message);
      } else {
        this.error.set(t('The import failed. Try again in a moment.'));
      }
    } finally {
      this.loading.set(false);
    }
  }
}
