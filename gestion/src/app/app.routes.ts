import { inject } from '@angular/core';
import type { Routes } from '@angular/router';
import { Confirmation } from './confirmation';
import type { Editeur } from './editeur/editeur';
import { connecte, deconnecte } from './session.service';

// Chaque page est téléchargée seulement quand on l'ouvre. `droit` : voir SessionService.
// `pleinePage` : la page occupe toute la fenêtre et le menu se réduit (voir Cadre).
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
        path: 'affichages',
        pathMatch: 'full',
        title: 'Affichages · Affichage dynamique',
        canActivate: [connecte],
        data: { droit: 'publier' },
        loadComponent: () => import('./affichages/affichages').then((m) => m.Affichages),
      },
      {
        path: 'affichages/:id',
        title: 'Modifier un affichage · Affichage dynamique',
        canActivate: [connecte],
        data: { droit: 'publier', pleinePage: true },
        canDeactivate: [
          (page: Editeur) =>
            !page.modifie() ||
            inject(Confirmation).demander({
              titre: 'Quitter sans valider ?',
              texte: "Vos changements ne sont pas partis aux écrans. L'affiche sera perdue.",
              action: 'Quitter',
              danger: true,
            }),
        ],
        loadComponent: () => import('./editeur/editeur').then((m) => m.Editeur),
      },
      {
        path: 'mediatheque',
        title: 'Médiathèque · Affichage dynamique',
        canActivate: [connecte],
        data: { droit: 'publier' },
        loadComponent: () => import('./mediatheque/mediatheque').then((m) => m.Mediatheque),
      },
      {
        path: 'ecrans',
        pathMatch: 'full',
        title: 'Écrans · Affichage dynamique',
        canActivate: [connecte],
        data: { droit: 'ecrans' },
        loadComponent: () => import('./ecrans/ecrans').then((m) => m.Ecrans),
      },
      {
        // Aussi l'adresse du QR code montré par un écran à installer, suivie de ?code=
        path: 'ecrans/ajouter',
        title: 'Ajouter un écran · Affichage dynamique',
        canActivate: [connecte],
        data: { droit: 'ecrans' },
        loadComponent: () => import('./ecrans/ajouter-ecran').then((m) => m.AjouterEcran),
      },
      // Ancienne adresse, peut-être gardée en favori
      { path: 'affichage', redirectTo: 'affichages' },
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
