import { Component, inject } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Envoi } from '../envoi';
import { SessionService } from '../session.service';
import { Porte } from './porte';

@Component({
  selector: 'app-connexion',
  imports: [ReactiveFormsModule, RouterLink, Porte],
  template: `
    <app-porte>
      <h1>Connexion</h1>
      <form [formGroup]="formulaire" ngNativeValidate (ngSubmit)="connecter()">
        <p>
          <label for="email">Adresse e-mail</label>
          <input
            id="email"
            type="email"
            formControlName="email"
            required
            autocomplete="username"
            autofocus
          />
        </p>
        <p>
          <label for="mot-de-passe">Mot de passe</label>
          <input
            id="mot-de-passe"
            type="password"
            formControlName="motDePasse"
            required
            autocomplete="current-password"
          />
        </p>
        <p class="erreur" role="alert">{{ envoi.erreur() }}</p>
        <button type="submit" class="bouton principal large" [disabled]="envoi.enCours()">
          Se connecter
        </button>
      </form>
      <p class="aide">
        Mot de passe oublié ? Demandez un nouveau lien à un administrateur de votre entreprise.
      </p>
      @if (session.etat()?.inscription) {
        <p class="aide">
          Pas encore de compte ? <a routerLink="/inscription">Créer votre espace</a>
        </p>
      }
    </app-porte>
  `,
})
export class Connexion {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly session = inject(SessionService);
  protected readonly envoi = new Envoi();
  protected readonly formulaire = new FormGroup({
    email: new FormControl('', { nonNullable: true }),
    motDePasse: new FormControl('', { nonNullable: true }),
  });

  protected async connecter() {
    const connecte = await this.envoi.lancer(() =>
      this.session.envoyer('connexion', this.formulaire.getRawValue()),
    );
    // Le routeur n'ouvre que des pages de l'application, jamais un autre site.
    const retour = this.route.snapshot.queryParamMap.get('retour') ?? '/';
    if (connecte) await this.router.navigateByUrl(retour);
  }
}
