import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Affichage } from '../../../commun/contenu';
import { CarteAffichage } from './affichages/carte-affichage';
import { DirectService } from './direct.service';
import { Icone } from './icone';
import { Miniature } from './miniature';
import { SessionService } from './session.service';

@Component({
  selector: 'app-accueil',
  imports: [RouterLink, CarteAffichage, Icone, Miniature],
  template: `
    <header class="titre-page">
      <div>
        <h1>Bonjour {{ session.moi()?.nom }}</h1>
        <p class="sous-titre">Voici ce que montrent vos écrans en ce moment.</p>
      </div>
      @if (session.peut('publier')) {
        <a class="bouton principal" routerLink="/affichages">Gérer les affichages</a>
      }
    </header>

    @if (vedette(); as affichage) {
      <section class="vedette">
        <div class="texte">
          <span class="etiquette" [class.vive]="nombre(affichage.id)">{{
            etat(affichage.id)
          }}</span>
          <h2>{{ affichage.nom }}</h2>
          @if (session.peut('publier')) {
            <a class="bouton" [routerLink]="['/affichages', affichage.id]"
              ><app-icone nom="crayon" />Modifier</a
            >
          }
        </div>
        <div class="ecrans" aria-hidden="true">
          <app-miniature class="paysage" [contenu]="affichage.contenu" />
          <app-miniature class="portrait" [contenu]="affichage.contenu" />
        </div>
      </section>
    }

    @if (autres().length) {
      <h2 class="suite">Vos autres affichages</h2>
      <div class="grille">
        @for (affichage of autres(); track affichage.id) {
          <app-carte-affichage [affichage]="affichage">
            @if (session.peut('publier')) {
              <a class="bouton" [routerLink]="['/affichages', affichage.id]">Modifier</a>
            }
          </app-carte-affichage>
        }
      </div>
    }
    @if (direct.affichages()?.length === 0) {
      <p class="vide">Aucun affichage pour l'instant.</p>
    }
  `,
  styles: `
    .vedette {
      display: grid;
      grid-template-columns: minmax(200px, 1fr) minmax(0, 2.4fr);
      gap: 32px;
      align-items: center;
      padding: 36px;
      color: #fff;
      background: var(--marque);
      border-radius: 24px;
    }
    .texte {
      display: grid;
      gap: 14px;
      justify-items: start;
    }
    .vedette h2 {
      margin: 0 0 6px;
      font-size: 32px;
      letter-spacing: -0.03em;
      overflow-wrap: anywhere;
    }
    .vedette .bouton {
      border-color: transparent;
    }
    /* Même hauteur pour les deux : 16/9 et 9/16 */
    .ecrans {
      display: flex;
      gap: 20px;
      min-width: 0;
    }
    app-miniature {
      min-width: 0;
      border: 5px solid var(--nuit);
      border-radius: 12px;
      box-shadow: 0 16px 36px rgb(13 18 48 / 35%);
    }
    .paysage {
      flex: 256 1 0;
      aspect-ratio: 16 / 9;
    }
    .portrait {
      flex: 81 1 0;
      aspect-ratio: 9 / 16;
    }
    .suite {
      margin: 36px 0 16px;
    }
    @media (max-width: 960px) {
      .vedette {
        grid-template-columns: minmax(0, 1fr);
        gap: 24px;
        padding: 24px 20px;
      }
      .vedette h2 {
        font-size: 26px;
      }
      .ecrans {
        gap: 12px;
      }
      app-miniature {
        border-width: 3px;
        border-radius: 8px;
      }
    }
  `,
})
export class Accueil {
  protected readonly session = inject(SessionService);
  protected readonly direct = inject(DirectService);
  // En grand : l'affichage vu sur le plus d'écrans.
  protected readonly vedette = computed(() =>
    this.direct
      .affichages()
      ?.reduce<Affichage | undefined>(
        (choix, a) => (choix && this.nombre(choix.id) >= this.nombre(a.id) ? choix : a),
        undefined,
      ),
  );
  protected readonly autres = computed(
    () => this.direct.affichages()?.filter((a) => a.id !== this.vedette()?.id) ?? [],
  );

  protected nombre(id: string) {
    return this.direct.ecrans()[id] ?? 0;
  }
  protected etat(id: string) {
    const n = this.nombre(id);
    if (!n) return 'Aucun écran connecté';
    return n === 1 ? '1 écran connecté' : `${n} écrans connectés`;
  }
}
