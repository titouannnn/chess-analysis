import { inject } from '@angular/core';
import { RedirectCommand, Router, Routes } from '@angular/router';
import { Platform } from './core/models';

export const routes: Routes = [
  { path: '', pathMatch: 'full', title: 'Chess Analysis', loadComponent: () => import('./features/home/home').then((m) => m.Home) },
  { path: 'dashboard', title: 'Dashboard', loadComponent: () => import('./features/dashboard/dashboard').then((m) => m.Dashboard) },
  { path: 'games', title: 'Games', loadComponent: () => import('./features/games/games').then((m) => m.Games) },
  { path: 'openings', title: 'Openings', loadComponent: () => import('./features/openings/openings').then((m) => m.Openings) },
  { path: 'openings/:tag', title: 'Opening', loadComponent: () => import('./features/openings/opening-sheet').then((m) => m.OpeningSheet) },
  { path: 'lab', title: 'Lab', loadComponent: () => import('./features/lab/lab').then((m) => m.Lab) },
  { path: 'analysis', title: 'Analysis', loadComponent: () => import('./features/analysis/analysis').then((m) => m.Analysis) },
  { path: 'analysis/:gameId', title: 'Analysis', loadComponent: () => import('./features/analysis/analysis').then((m) => m.Analysis) },
  { path: 'puzzles', title: 'Puzzles', loadComponent: () => import('./features/puzzles/puzzles').then((m) => m.Puzzles) },

  // Adresses de la première version.
  { path: 'chessboard', redirectTo: 'analysis' },
  {
    path: 'stats-elo',
    canActivate: [
      (route) => {
        const pseudo = route.queryParamMap.get('pseudo');
        const platform: Platform = route.queryParamMap.get('platform') === 'lichess' ? 'lichess' : 'chess.com';
        return new RedirectCommand(inject(Router).createUrlTree(['/dashboard'], { queryParams: pseudo ? { player: pseudo, platform } : {} }));
      },
    ],
    children: [],
  },
  { path: '**', redirectTo: '' },
];
