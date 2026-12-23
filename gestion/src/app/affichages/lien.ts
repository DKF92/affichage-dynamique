import { HttpClient, httpResource } from '@angular/common/http';
import { Component, computed, inject, input, linkedSignal, output } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { Affichage } from '../../../../commun/contenu';
import { Confirmation } from '../confirmation';
import { Copier } from '../copier';
import { Envoi } from '../envoi';
import { Fenetre } from '../fenetre';
import { Icone } from '../icone';
import { SessionService } from '../session.service';
import { QrCode } from './qr-code';

// Tout pour ouvrir un affichage sur un écran : QR code à scanner ou adresse à taper.
@Component({
  selector: 'app-lien',
  imports: [Copier, Fenetre, Icone, QrCode],
  template: `
    <app-fenetre [titre]="affichage().nom" (fermer)="fermer.emit()">
      @if (acces.hasValue()) {
        @if (adresse(); as adresse) {
          <div class="qr"><app-qr-code [texte]="adresse" /></div>
          <p>
            <strong>Téléphone ou tablette :</strong> scannez ce QR code avec l'appareil photo.<br />
            <strong>Télévision ou ordinateur :</strong> tapez dans le navigateur
            <strong class="adresse">{{ courte(adresse) }}</strong>
          </p>
          @if (acces.value().adresses.length > 1) {
            <label for="reseau">Réseau</label>
            <select
              id="reseau"
              #reseau
              [value]="adresse"
              (change)="adresseChoisie.set(reseau.value)"
            >
              @for (possible of acces.value().adresses; track possible) {
                <option [value]="possible" [selected]="possible === adresse">
                  {{ hote(possible) }}
                </option>
              }
            </select>
            <small>Si l'écran n'ouvre pas la page, essayez un autre réseau de la liste.</small>
          }
          <app-copier [texte]="adresse" nom="Adresse de l'affichage" />
          @if (adresse.startsWith('http:')) {
            <small>L'appareil doit être sur le même Wi-Fi que l'ordinateur du serveur.</small>
          }
        } @else {
          <p>
            L'ordinateur du serveur n'est relié à aucun réseau : seul cet appareil peut ouvrir
            l'affichage.
          </p>
        }
        <a
          class="bouton large"
          [href]="'/ecran/?cle=' + acces.value().cle"
          target="_blank"
          rel="noopener"
          ><app-icone nom="ouvrir" />Ouvrir sur cet appareil</a
        >
        @if (session.peut('administrer')) {
          <details>
            <summary>Remplacer ce lien</summary>
            @if (acces.value().sansCle) {
              <p>
                Vos premiers écrans fonctionnent encore sans clé : toute personne qui ouvre
                l'adresse
                <strong>/ecran</strong> voit cet affichage.
              </p>
            }
            <p>
              À faire si quelqu'un qui ne devait pas connaître ce lien l'a vu. Les écrans ouverts
              avec ce lien s'arrêtent. Ceux de la page « Écrans » continuent.
            </p>
            <button
              type="button"
              class="bouton danger"
              [disabled]="envoi.enCours()"
              (click)="remplacer()"
            >
              Remplacer le lien
            </button>
          </details>
        }
        <p class="erreur" role="alert">{{ envoi.erreur() }}</p>
        <p class="succes" role="status">{{ envoi.succes() }}</p>
      } @else if (acces.error()) {
        <p class="erreur" role="alert">Le lien n'a pas pu être lu. Fermez, puis réessayez.</p>
      }
    </app-fenetre>
  `,
  styles: `
    .qr {
      width: min(260px, 100%);
      margin: 0 auto 16px;
      overflow: hidden;
      border: 1px solid var(--trait);
      border-radius: var(--rayon);
    }
    .adresse {
      color: var(--marque);
      overflow-wrap: anywhere;
    }
    app-copier {
      margin-top: 12px;
    }
    .large {
      margin-top: 20px;
    }
    details {
      margin-top: 16px;
    }
    summary {
      padding: 8px 0;
      color: var(--encre-douce);
      font-size: 15px;
      cursor: pointer;
    }
  `,
})
export class Lien {
  private readonly http = inject(HttpClient);
  private readonly confirmation = inject(Confirmation);
  protected readonly session = inject(SessionService);
  readonly affichage = input.required<Affichage>();
  readonly fermer = output();

  protected readonly envoi = new Envoi();
  // Seul l'identifiant compte : ne pas relire le lien à chaque changement de contenu.
  private readonly chemin = computed(() => `/api/affichages/${this.affichage().id}`);
  protected readonly acces = httpResource<{ cle: string; sansCle: boolean; adresses: string[] }>(
    () => `${this.chemin()}/lien`,
  );
  // Plusieurs adresses quand l'ordinateur est sur plusieurs réseaux (câble et Wi-Fi).
  protected readonly adresseChoisie = linkedSignal<string | undefined>(() =>
    this.acces.hasValue() ? this.acces.value().adresses[0] : undefined,
  );
  protected readonly adresse = this.adresseChoisie.asReadonly();

  // Sans « http:// » : moins à taper avec une télécommande.
  protected courte(adresse: string) {
    return adresse.replace(/^https?:\/\//, '');
  }

  protected hote(adresse: string) {
    return new URL(adresse).hostname;
  }

  protected async remplacer() {
    const accord = await this.confirmation.demander({
      titre: 'Remplacer le lien ?',
      texte: `Les écrans ouverts avec le lien de « ${this.affichage().nom} » vont s'arrêter. Il faudra les relier de nouveau.`,
      action: 'Remplacer',
      danger: true,
    });
    if (!accord) return;
    await this.envoi.lancer(async () => {
      await firstValueFrom(this.http.post(`${this.chemin()}/nouveau-lien`, {}));
      this.acces.reload();
      return 'Lien remplacé. Reliez vos écrans avec le nouveau QR code.';
    });
  }
}
