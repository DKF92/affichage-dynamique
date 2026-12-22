import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DirectService } from './direct.service';
import { Miniature } from './miniature';
import { SessionService } from './session.service';

@Component({
  selector: 'app-accueil',
  imports: [RouterLink, Miniature],
  template: `
    <header class="titre-page">
      <h1>Bonjour {{ session.moi()?.nom }}</h1>
      @if (session.peut('publier')) {
        <a class="bouton principal" routerLink="/affichage">Changer l'affichage</a>
      }
    </header>

    <p class="etat">
      <span class="voyant" [class.allume]="direct.ecrans()"></span>
      {{ etat() }}
      @if (!direct.ecrans() && session.peut('ecrans')) {
        <a routerLink="/ecrans">Relier un écran</a>
      }
    </p>

    <h2>Sur vos écrans en ce moment</h2>
    @if (direct.contenu(); as contenu) {
      <div class="mur">
        <figure class="paysage">
          <app-miniature [contenu]="contenu" />
          <figcaption>Écran en paysage</figcaption>
        </figure>
        <figure class="portrait">
          <app-miniature [contenu]="contenu" />
          <figcaption>Écran en portrait</figcaption>
        </figure>
      </div>
    }
  `,
  styles: `
    .etat {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 10px;
      align-items: center;
      margin: 0 0 32px;
      font-size: 18px;
    }
    .voyant {
      width: 12px;
      height: 12px;
      background: #a9b3ab;
      border-radius: 50%;
    }
    .voyant.allume {
      background: #27a35a;
    }
    .mur {
      display: flex;
      gap: 24px;
      max-width: 900px;
    }
    /* Même hauteur pour les deux : 16/9 et 9/16 */
    .paysage {
      flex: 256 1 0;
    }
    .portrait {
      flex: 81 1 0;
    }
    figure {
      min-width: 0;
      margin: 0;
    }
    app-miniature {
      aspect-ratio: 16 / 9;
      border: 6px solid #15211a;
      border-radius: 8px;
    }
    .portrait app-miniature {
      aspect-ratio: 9 / 16;
    }
    figcaption {
      margin-top: 8px;
      color: var(--encre-douce);
      font-size: 14px;
    }
    @media (max-width: 760px) {
      .mur {
        gap: 12px;
      }
      app-miniature {
        border-width: 3px;
      }
    }
  `,
})
export class Accueil {
  protected readonly session = inject(SessionService);
  protected readonly direct = inject(DirectService);
  protected readonly etat = computed(() => {
    const n = this.direct.ecrans();
    if (!n) return "Aucun écran n'est connecté.";
    return n === 1 ? '1 écran connecté' : `${n} écrans connectés`;
  });
}
