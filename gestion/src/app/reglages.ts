import { HttpClient } from '@angular/common/http';
import { Component, inject } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { Envoi } from './envoi';
import { SessionService } from './session.service';

const champ = (valeur = '') => new FormControl(valeur, { nonNullable: true });

@Component({
  selector: 'app-reglages',
  imports: [ReactiveFormsModule],
  templateUrl: './reglages.html',
  styles: `
    form {
      max-width: 420px;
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
