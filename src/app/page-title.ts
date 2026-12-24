import { Injectable, effect, inject, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { t } from './core/i18n';

const SITE = 'Chess Analysis';

/** Titre de l'onglet : celui de la page, traduit, puis le nom du site. */
@Injectable({ providedIn: 'root' })
export class PageTitle extends TitleStrategy {
  private readonly document = inject(Title);
  private readonly page = signal<string | null>(null);

  constructor() {
    super();
    effect(() => {
      const page = this.page();
      this.document.setTitle(page && page !== SITE ? `${t(page)} · ${SITE}` : SITE);
    });
  }

  override updateTitle(state: RouterStateSnapshot): void {
    this.page.set(this.buildTitle(state) ?? null);
  }
}
