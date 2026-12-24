import { inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { TitleStrategy, provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { App } from './app/app';
import { routes } from './app/app.routes';
import { setLang } from './app/core/i18n';
import { SettingsStore } from './app/core/settings.store';
import { PageTitle } from './app/page-title';

bootstrapApplication(App, {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding(), withInMemoryScrolling({ scrollPositionRestoration: 'enabled' })),
    { provide: TitleStrategy, useExisting: PageTitle },
    // Le dictionnaire doit être là avant le premier affichage ; sans lui, le site reste en anglais.
    provideAppInitializer(() => setLang(inject(SettingsStore).lang()).catch(() => undefined)),
  ],
}).catch((err: unknown) => console.error(err));
