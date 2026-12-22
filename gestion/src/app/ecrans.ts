import { httpResource, HttpClient } from '@angular/common/http';
import { Component, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Copier } from './copier';
import { DirectService } from './direct.service';
import { Envoi } from './envoi';
import { SessionService } from './session.service';

@Component({
  selector: 'app-ecrans',
  imports: [Copier],
  template: `
    <h1>Écrans</h1>
    <p class="nombre">
      <strong>{{ direct.ecrans() }}</strong>
      {{ direct.ecrans() > 1 ? 'écrans connectés' : 'écran connecté' }} en ce moment
    </p>

    @if (acces.hasValue()) {
      <section class="carte">
        <h2>Relier un écran</h2>
        <p>
          Dans le navigateur de la télévision, de la tablette ou du téléphone, ouvrez cette adresse.
          @if (acces.value().adresses[0]?.startsWith('http:')) {
            L'appareil doit être sur le même Wi-Fi que cet ordinateur.
          }
        </p>
        <div class="adresses">
          @for (adresse of acces.value().adresses; track adresse) {
            <app-copier [texte]="adresse" nom="Adresse pour les écrans" />
          } @empty {
            <p>Cet ordinateur n'est relié à aucun réseau.</p>
          }
        </div>
        <a class="bouton" [href]="'/ecran/?cle=' + acces.value().cle" target="_blank" rel="noopener"
          >Ouvrir un écran sur cet appareil</a
        >
      </section>

      @if (session.peut('administrer')) {
        <section class="carte">
          <h2>Changer la clé des écrans</h2>
          @if (acces.value().sansCle) {
            <p>
              Vos écrans installés avant la création des comptes fonctionnent encore sans clé. Toute
              personne qui ouvre l'adresse <strong>/ecran</strong> voit donc votre affichage.
            </p>
          }
          <p>
            Si l'adresse a été vue par quelqu'un qui ne devait pas la connaître, changez la clé.
            Tous les écrans s'arrêtent alors et devront être reliés avec la nouvelle adresse.
          </p>
          <button
            type="button"
            class="bouton danger"
            [disabled]="envoi.enCours()"
            (click)="changerCle()"
          >
            Changer la clé
          </button>
          <p class="erreur" role="alert">{{ envoi.erreur() }}</p>
          <p class="succes" role="status">{{ envoi.succes() }}</p>
        </section>
      }
    }
    @if (acces.error()) {
      <p class="erreur" role="alert">Les adresses n'ont pas pu être lues. Rechargez la page.</p>
    }
  `,
  styles: `
    .nombre {
      margin: 0 0 28px;
      font-size: 18px;
    }
    .nombre strong {
      font-family: var(--police-titre);
      font-size: 34px;
    }
    .adresses {
      display: grid;
      gap: 8px;
      max-width: 520px;
      margin-bottom: 16px;
    }
  `,
})
export class Ecrans {
  private readonly http = inject(HttpClient);
  protected readonly direct = inject(DirectService);
  protected readonly session = inject(SessionService);
  protected readonly envoi = new Envoi();
  protected readonly acces = httpResource<{ cle: string; sansCle: boolean; adresses: string[] }>(
    () => '/api/ecrans',
  );

  protected async changerCle() {
    if (!confirm('Tous vos écrans vont s’arrêter. Changer la clé ?')) return;
    await this.envoi.lancer(async () => {
      await firstValueFrom(this.http.post('/api/ecrans/nouvelle-cle', {}));
      this.acces.reload();
      return 'Clé changée. Reliez vos écrans avec la nouvelle adresse ci-dessus.';
    });
  }
}
