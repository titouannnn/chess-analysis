import { inject } from '@angular/core';
import { RedirectCommand, Router, Routes } from '@angular/router';
import { Platform } from './core/models';

export const routes: Routes = [
  { path: '', pathMatch: 'full', title: 'Chess Analysis', loadComponent: () => import('./features/home/home').then((m) => m.Home) },
  { path: 'tableau-de-bord', title: 'Tableau de bord · Chess Analysis', loadComponent: () => import('./features/dashboard/dashboard').then((m) => m.Dashboard) },
  { path: 'parties', title: 'Parties · Chess Analysis', loadComponent: () => import('./features/games/games').then((m) => m.Games) },
  { path: 'ouvertures', title: 'Ouvertures · Chess Analysis', loadComponent: () => import('./features/openings/openings').then((m) => m.Openings) },
  { path: 'ouvertures/:tag', title: 'Ouverture · Chess Analysis', loadComponent: () => import('./features/openings/opening-sheet').then((m) => m.OpeningSheet) },
  { path: 'labo', title: 'Labo · Chess Analysis', loadComponent: () => import('./features/labo/labo').then((m) => m.Labo) },
  { path: 'analyse', title: 'Analyse · Chess Analysis', loadComponent: () => import('./features/analysis/analysis').then((m) => m.Analysis) },
  { path: 'analyse/:gameId', title: 'Analyse · Chess Analysis', loadComponent: () => import('./features/analysis/analysis').then((m) => m.Analysis) },
  { path: 'puzzles', title: 'Puzzles · Chess Analysis', loadComponent: () => import('./features/puzzles/puzzles').then((m) => m.Puzzles) },

  // Adresses de la première version.
  { path: 'chessboard', redirectTo: 'analyse' },
  {
    path: 'stats-elo',
    canActivate: [
      (route) => {
        const pseudo = route.queryParamMap.get('pseudo');
        const platform: Platform = route.queryParamMap.get('platform') === 'lichess' ? 'lichess' : 'chess.com';
        return new RedirectCommand(inject(Router).createUrlTree(['/tableau-de-bord'], { queryParams: pseudo ? { joueur: pseudo, site: platform } : {} }));
      },
    ],
    children: [],
  },
  { path: '**', redirectTo: '' },
];
