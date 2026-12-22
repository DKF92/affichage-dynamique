import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CarteAffichage } from './affichages/carte-affichage';
import { DirectService } from './direct.service';
import { SessionService } from './session.service';

@Component({
  selector: 'app-accueil',
  imports: [RouterLink, CarteAffichage],
  template: `
    <header class="titre-page">
      <div>
        <h1>Bonjour {{ session.moi()?.nom }}</h1>
        <p class="sous-titre">{{ etat() }}</p>
      </div>
      @if (session.peut('publier')) {
        <a class="bouton principal" routerLink="/affichages">Gérer les affichages</a>
      }
    </header>

    <h2>Sur vos écrans en ce moment</h2>
    <div class="grille">
      @for (affichage of direct.affichages(); track affichage.id) {
        <app-carte-affichage [affichage]="affichage">
          @if (session.peut('publier')) {
            <a class="bouton" [routerLink]="['/affichages', affichage.id]">Modifier</a>
          }
        </app-carte-affichage>
      }
    </div>
    @if (direct.affichages()?.length === 0) {
      <p class="vide">Aucun affichage pour l'instant.</p>
    }
  `,
  styles: `
    h2 {
      margin-bottom: 16px;
    }
  `,
})
export class Accueil {
  protected readonly session = inject(SessionService);
  protected readonly direct = inject(DirectService);
  protected readonly etat = computed(() => {
    const n = this.direct.totalEcrans();
    if (!n) return "Aucun écran n'est connecté.";
    return n === 1 ? '1 écran connecté' : `${n} écrans connectés`;
  });
}
