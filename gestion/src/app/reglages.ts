import { HttpClient } from '@angular/common/http';
import { Component, inject } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { Envoi } from './envoi';
import { Icone } from './icone';
import { SessionService } from './session.service';

const champ = (valeur = '') => new FormControl(valeur, { nonNullable: true });

@Component({
  selector: 'app-reglages',
  imports: [ReactiveFormsModule, Icone],
  templateUrl: './reglages.html',
  styles: `
    /* Le sujet à gauche, le formulaire à droite */
    .carte {
      display: grid;
      grid-template-columns: 300px minmax(0, 440px);
      gap: 20px 48px;
      padding: 28px;
    }
    .sujet {
      display: flex;
      gap: 14px;
    }
    .sujet p {
      margin: 0;
      color: var(--encre-douce);
      font-size: 14px;
    }
    form > :last-child {
      margin-bottom: 0;
    }
    @media (max-width: 960px) {
      .carte {
        grid-template-columns: minmax(0, 1fr);
        padding: 20px 18px;
      }
    }
  `,
})
export class Reglages {
  private readonly http = inject(HttpClient);
  protected readonly session = inject(SessionService);
  private readonly moi = this.session.moi()!;

  protected readonly compte = new FormGroup({
    nom: champ(this.moi.nom),
    email: champ(this.moi.email),
    motDePasse: champ(),
  });
  protected readonly motDePasse = new FormGroup({ actuel: champ(), nouveau: champ() });
  protected readonly entreprise = new FormGroup({ nom: champ(this.moi.entreprise) });
  protected readonly envois = {
    compte: new Envoi(),
    motDePasse: new Envoi(),
    entreprise: new Envoi(),
    autres: new Envoi(),
  };

  protected emailChange() {
    return this.compte.value.email !== this.session.moi()?.email;
  }

  protected enregistrerCompte() {
    return this.envois.compte.lancer(async () => {
      const { nom, email, motDePasse } = this.compte.getRawValue();
      const saisie = { nom, email, motDePasse: motDePasse || undefined };
      await firstValueFrom(this.http.patch('/api/compte', saisie));
      await this.session.charger();
      this.compte.controls.motDePasse.reset();
      return 'Enregistré.';
    });
  }

  protected changerMotDePasse() {
    return this.envois.motDePasse.lancer(async () => {
      const saisie = this.motDePasse.getRawValue();
      await firstValueFrom(this.http.post('/api/compte/mot-de-passe', saisie));
      this.motDePasse.reset();
      return 'Mot de passe changé. Vos autres appareils sont déconnectés.';
    });
  }

  protected deconnecterAutres() {
    return this.envois.autres.lancer(async () => {
      await firstValueFrom(this.http.post('/api/compte/deconnecter-autres', {}));
      return 'Vos autres appareils sont déconnectés.';
    });
  }

  protected renommerEntreprise() {
    return this.envois.entreprise.lancer(async () => {
      await firstValueFrom(this.http.patch('/api/entreprise', this.entreprise.getRawValue()));
      await this.session.charger();
      return 'Enregistré.';
    });
  }
}
