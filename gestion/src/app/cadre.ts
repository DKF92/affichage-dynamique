import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  ActivatedRoute,
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { DirectService } from './direct.service';
import { Icone, type NomIcone } from './icone';
import { Logo } from './logo';
import { type Droit, SessionService } from './session.service';

const MENU: { chemin: string; nom: string; icone: NomIcone; droit?: Droit }[] = [
  { chemin: '/', nom: 'Accueil', icone: 'accueil' },
  { chemin: '/affichages', nom: 'Affichages', icone: 'affichage', droit: 'publier' },
  { chemin: '/ecrans', nom: 'Écrans', icone: 'ecrans', droit: 'ecrans' },
  {
    chemin: '/mediatheque',
    nom: 'Médiathèque',
    icone: 'mediatheque',
    droit: 'publier',
  },
  { chemin: '/equipe', nom: 'Équipe', icone: 'equipe', droit: 'administrer' },
  { chemin: '/reglages', nom: 'Réglages', icone: 'reglages' },
];

// Le menu, autour de toutes les pages. À gauche sur ordinateur, en bas sur téléphone.
@Component({
  selector: 'app-cadre',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icone, Logo],
  host: { '[class.pleine-page]': 'pleinePage()' },
  templateUrl: './cadre.html',
  styleUrl: './cadre.css',
})
export class Cadre {
  protected readonly session = inject(SessionService);
  protected readonly direct = inject(DirectService);
  protected readonly initiales = computed(() =>
    (this.session.moi()?.nom ?? '')
      .split(/\s+/)
      .slice(0, 2)
      .map((mot) => mot.charAt(0).toUpperCase())
      .join(''),
  );
  // L'éditeur demande toute la place : le menu se réduit à ses icônes (voir app.routes.ts).
  private readonly route = inject(ActivatedRoute);
  protected readonly pleinePage = toSignal(
    inject(Router).events.pipe(
      filter((e) => e instanceof NavigationEnd),
      startWith(null),
      map(() => {
        let page = this.route.snapshot;
        while (page.firstChild) page = page.firstChild;
        return page.data['pleinePage'] === true;
      }),
    ),
    { initialValue: false },
  );
  protected readonly menu = computed(() =>
    MENU.filter(({ droit }) => !droit || this.session.peut(droit)),
  );
}
