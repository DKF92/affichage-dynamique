import { Component, inject } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Envoi } from '../envoi';
import { SessionService } from '../session.service';
import { Porte } from './porte';

const champ = () => new FormControl('', { nonNullable: true });

@Component({
  selector: 'app-inscription',
  imports: [ReactiveFormsModule, RouterLink, Porte],
  template: `
    <app-porte>
      <h1>Créez votre espace</h1>
      @if (session.etat()?.inscription) {
        <p>Vous en serez l'administrateur, et pourrez ensuite inviter votre équipe.</p>
        <form [formGroup]="formulaire" ngNativeValidate (ngSubmit)="inscrire()">
          <p>
            <label for="entreprise">Nom de l'entreprise</label>
            <input
              id="entreprise"
              formControlName="entreprise"
              required
              maxlength="80"
              autocomplete="organization"
            />
          </p>
          <p>
            <label for="nom">Votre nom</label>
            <input id="nom" formControlName="nom" required maxlength="80" autocomplete="name" />
          </p>
          <p>
            <label for="email">Adresse e-mail</label>
            <input
              id="email"
              type="email"
              formControlName="email"
              required
              autocomplete="username"
            />
          </p>
          <p>
            <label for="mot-de-passe">Mot de passe</label>
            <input
              id="mot-de-passe"
              type="password"
              formControlName="motDePasse"
              required
              minlength="12"
              maxlength="128"
              autocomplete="new-password"
              aria-describedby="regle"
            />
            <small id="regle"
              >12 caractères au minimum. Une phrase de quelques mots convient.</small
            >
          </p>
          <p class="erreur" role="alert">{{ envoi.erreur() }}</p>
          <button type="submit" class="bouton principal large" [disabled]="envoi.enCours()">
            Créer mon espace
          </button>
        </form>
      } @else if (session.etat()?.premier) {
        <p>
          Le premier compte se crée depuis l'ordinateur qui fait tourner l'application. Ouvrez-y
          cette page.
        </p>
      } @else {
        <p>Les inscriptions sont fermées. Demandez une invitation à votre administrateur.</p>
      }
      @if (!session.etat()?.premier) {
        <p class="aide">Déjà un compte ? <a routerLink="/connexion">Se connecter</a></p>
      }
    </app-porte>
  `,
})
export class Inscription {
  private readonly router = inject(Router);
  protected readonly session = inject(SessionService);
  protected readonly envoi = new Envoi();
  protected readonly formulaire = new FormGroup({
    entreprise: champ(),
    nom: champ(),
    email: champ(),
    motDePasse: champ(),
  });

  protected async inscrire() {
    const inscrit = await this.envoi.lancer(() =>
      this.session.envoyer('inscription', this.formulaire.getRawValue()),
    );
    if (inscrit) await this.router.navigateByUrl('/');
  }
}
