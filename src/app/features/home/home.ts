import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideX } from '@ng-icons/lucide';
import { HlmButton } from '@spartan-ng/helm/button';
import { HlmInput } from '@spartan-ng/helm/input';
import { HlmToggleGroupImports } from '@spartan-ng/helm/toggle-group';
import { INITIAL_FEN, playSans } from '../../core/chess/position';
import { ImportError, isAbort } from '../../core/data/http';
import { LibraryStore } from '../../core/library.store';
import { Platform, Profile } from '../../core/models';
import { Board } from '../../ui/board';
import { plural } from '../../ui/format';
import { OPERA_SANS } from './opera';

const USERNAME = /^[\w-]{2,30}$/;
const MOVES = playSans(OPERA_SANS);
/** La position après 9. Fg5 b5, juste avant le sacrifice. */
const START = 18;

@Component({
  selector: 'ca-home',
  imports: [FormsModule, RouterLink, Board, NgIcon, HlmButton, HlmInput, HlmToggleGroupImports],
  providers: [provideIcons({ lucideX })],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home {
  protected readonly library = inject(LibraryStore);
  private readonly router = inject(Router);

  protected readonly platforms = [
    { value: 'chess.com' as Platform, label: 'Chess.com' },
    { value: 'lichess' as Platform, label: 'Lichess' },
  ];
  protected readonly platform = signal<Platform>('chess.com');
  protected readonly username = signal('');
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly plural = plural;

  /* La partie de l'Opéra, rejouée en boucle. */
  private readonly ply = signal(START);
  protected readonly playing = signal(!matchMedia('(prefers-reduced-motion: reduce)').matches);
  protected readonly fen = computed(() => (this.ply() ? MOVES[this.ply() - 1].fen : INITIAL_FEN));
  protected readonly last = computed(() => (this.ply() ? MOVES[this.ply() - 1].uci : null));

  constructor() {
    let rest = 0;
    const timer = setInterval(() => {
      if (document.hidden || !this.playing()) return;
      if (this.ply() < MOVES.length) this.ply.update((p) => p + 1);
      else if (++rest > 3) {
        rest = 0;
        this.ply.set(0);
      }
    }, 1500);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected toggle(): void {
    this.playing.update((p) => !p);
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
    if (!name) return this.error.set('Entrez votre pseudo.');
    if (!USERNAME.test(name)) return this.error.set('Un pseudo ne contient que des lettres, des chiffres, des tirets et des tirets bas.');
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
      await this.router.navigate(['/tableau-de-bord']);
    } catch (e) {
      this.library.error.set(null);
      if (isAbort(e)) return;
      const site = this.platform() === 'lichess' ? 'Lichess' : 'Chess.com';
      if (e instanceof ImportError) {
        this.error.set(e.code === 'not-found' ? `Aucun joueur « ${this.username().trim()} » sur ${site}. Vérifiez l'orthographe ou changez de site.` : e.message);
      } else {
        this.error.set("L'import a échoué. Réessayez dans un instant.");
      }
    } finally {
      this.loading.set(false);
    }
  }
}
