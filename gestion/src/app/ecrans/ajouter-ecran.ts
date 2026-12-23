import { HttpClient, httpResource } from '@angular/common/http';
import { Component, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { DirectService } from '../direct.service';
import { Envoi } from '../envoi';

// Relie un écran qui montre un QR code. En scannant ce code, on arrive ici avec ?code= déjà rempli.
@Component({
  selector: 'app-ajouter-ecran',
  imports: [RouterLink],
  template: `
    <header class="titre-page">
      <div>
        <h1>Ajouter un écran</h1>
        <p class="sous-titre">Télévision, tablette, ordinateur ou téléphone.</p>
      </div>
    </header>
    <section class="carte">
      @if (!codeScanne) {
        <h2>1. Sur l'écran à installer</h2>
        @if (adresses.hasValue()) {
          @if (adresses.value().length) {
            <p>Ouvrez le navigateur et tapez cette adresse :</p>
            @for (adresse of adresses.value(); track adresse) {
              @if (!$first) {
                <span class="ou">ou, si elle ne s'ouvre pas :</span>
              }
              <strong class="adresse">{{ courte(adresse) }}</strong>
            }
            @if (adresses.value()[0].startsWith('http:')) {
              <small>L'écran doit être sur le même Wi-Fi que l'ordinateur du serveur.</small>
            }
          } @else {
            <p>
              L'ordinateur du serveur n'est relié à aucun réseau : seul cet appareil peut devenir un
              écran.
            </p>
          }
        }
        <p class="suite">
          Un QR code apparaît. Scannez-le avec votre téléphone, ou recopiez le code ci-dessous.
          <a href="/ecran/?installer" target="_blank" rel="noopener">Utiliser cet appareil</a>
        </p>
        <h2>2. Reliez-le</h2>
      }
      <form
        ngNativeValidate
        (submit)="$event.preventDefault(); relier(code.value, nom.value, affichage.value)"
      >
        <p>
          <label for="code">Code affiché par l'écran</label>
          <input
            #code
            id="code"
            class="code"
            [value]="codeScanne"
            required
            minlength="6"
            maxlength="9"
            placeholder="K7P 4XM"
            autocomplete="off"
            autocapitalize="characters"
            spellcheck="false"
          />
          @if (codeScanne) {
            <small>Vérifiez que votre écran montre bien ce code.</small>
          }
        </p>
        <p>
          <label for="nom">Nom de l'écran</label>
          <input
            #nom
            id="nom"
            required
            maxlength="80"
            placeholder="Télévision de la vitrine"
            autocomplete="off"
          />
        </p>
        <p>
          <label for="affichage">Ce qu'il doit montrer</label>
          <select #affichage id="affichage" required>
            @for (a of direct.affichages(); track a.id) {
              <option [value]="a.id">{{ a.nom }}</option>
            }
          </select>
          @if (direct.affichages()?.length === 0) {
            <small>Créez d'abord un <a routerLink="/affichages">affichage</a>.</small>
          }
        </p>
        <p class="erreur" role="alert">{{ envoi.erreur() }}</p>
        <button
          type="submit"
          class="bouton principal large"
          [disabled]="envoi.enCours() || !direct.affichages()?.length"
        >
          Relier cet écran
        </button>
      </form>
    </section>
  `,
  styles: `
    .carte {
      max-width: 560px;
    }
    .adresse {
      display: block;
      color: var(--marque);
      font-size: 22px;
      overflow-wrap: anywhere;
    }
    .ou {
      color: var(--encre-douce);
      font-size: 14px;
    }
    .suite {
      margin: 16px 0 28px;
    }
    .code {
      font-size: 22px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }
    .code::placeholder {
      font-weight: 400;
    }
  `,
})
export class AjouterEcran {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  protected readonly direct = inject(DirectService);
  protected readonly envoi = new Envoi();
  protected readonly codeScanne = (
    inject(ActivatedRoute).snapshot.queryParamMap.get('code') ?? ''
  ).replace(/^(.{3})(.{3})$/, '$1 $2');
  protected readonly adresses = httpResource<string[]>(() => '/api/ecrans/adresses');

  // Sans « http:// » : moins à taper avec une télécommande.
  protected courte(adresse: string) {
    return adresse.replace(/^https?:\/\//, '');
  }

  protected async relier(code: string, nom: string, affichageId: string) {
    const relie = await this.envoi.lancer(async () => {
      await firstValueFrom(this.http.post('/api/ecrans', { code, nom, affichageId }));
    });
    if (relie) await this.router.navigateByUrl('/ecrans', { replaceUrl: true });
  }
}
