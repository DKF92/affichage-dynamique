import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { DirectService } from './direct.service';
import { Icone, type NomIcone } from './icone';
import { type Droit, SessionService } from './session.service';

const MENU: { chemin: string; nom: string; icone: NomIcone; droit?: Droit }[] = [
  { chemin: '/', nom: 'Accueil', icone: 'accueil' },
  { chemin: '/affichage', nom: 'Affichage', icone: 'affichage', droit: 'publier' },
  { chemin: '/ecrans', nom: 'Écrans', icone: 'ecrans', droit: 'ecrans' },
  { chemin: '/equipe', nom: 'Équipe', icone: 'equipe', droit: 'administrer' },
  { chemin: '/reglages', nom: 'Réglages', icone: 'reglages' },
];

// Le menu, autour de toutes les pages. À gauche sur ordinateur, en bas sur téléphone.
@Component({
  selector: 'app-cadre',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icone],
  templateUrl: './cadre.html',
  styleUrl: './cadre.css',
})
export class Cadre {
  protected readonly session = inject(SessionService);
  protected readonly direct = inject(DirectService);
  protected readonly menu = computed(() =>
    MENU.filter(({ droit }) => !droit || this.session.peut(droit)),
  );
}
