import type { Routes } from '@angular/router';
import type { Saisie } from './saisie/saisie';
import { connecte, deconnecte } from './session.service';

// Chaque page est téléchargée seulement quand on l'ouvre. `droit` : voir SessionService.
export const routes: Routes = [
  {
    path: 'connexion',
    title: 'Connexion · Affichage dynamique',
    canActivate: [deconnecte],
    loadComponent: () => import('./comptes/connexion').then((m) => m.Connexion),
  },
  {
    path: 'inscription',
    title: 'Créer votre espace · Affichage dynamique',
    canActivate: [deconnecte],
    loadComponent: () => import('./comptes/inscription').then((m) => m.Inscription),
  },
  {
    path: 'bienvenue',
    title: 'Choisir un mot de passe · Affichage dynamique',
    loadComponent: () => import('./comptes/bienvenue').then((m) => m.Bienvenue),
  },
  {
    path: '',
    loadComponent: () => import('./cadre').then((m) => m.Cadre),
    canActivate: [connecte],
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'Accueil · Affichage dynamique',
        loadComponent: () => import('./accueil').then((m) => m.Accueil),
      },
      {
        path: 'affichage',
        title: 'Affichage · Affichage dynamique',
        canActivate: [connecte],
        data: { droit: 'publier' },
        canDeactivate: [
          (page: Saisie) =>
            !page.modifie() || confirm('Quitter la page ? La saisie non validée sera perdue.'),
        ],
        loadComponent: () => import('./saisie/saisie').then((m) => m.Saisie),
      },
      {
        path: 'ecrans',
        title: 'Écrans · Affichage dynamique',
        canActivate: [connecte],
        data: { droit: 'ecrans' },
        loadComponent: () => import('./ecrans').then((m) => m.Ecrans),
      },
      {
        path: 'equipe',
        title: 'Équipe · Affichage dynamique',
        canActivate: [connecte],
        data: { droit: 'administrer' },
        loadComponent: () => import('./equipe').then((m) => m.Equipe),
      },
      {
        path: 'reglages',
        title: 'Réglages · Affichage dynamique',
        loadComponent: () => import('./reglages').then((m) => m.Reglages),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
