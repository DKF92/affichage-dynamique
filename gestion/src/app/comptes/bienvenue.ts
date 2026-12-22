import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Envoi } from '../envoi';
import { SessionService } from '../session.service';
import { Porte } from './porte';

interface Lien {
  nom: string;
  email: string;
  entreprise: string;
  invitation: boolean;
}

// Ouverte par un lien d'invitation ou de mot de passe oublié. Le jeton est après le « # ».
@Component({
  selector: 'app-bienvenue',
  imports: [ReactiveFormsModule, RouterLink, Porte],
  template: `
    <app-porte>
      @if (lien(); as l) {
        <h1>{{ l.invitation ? 'Bienvenue ' + l.nom : 'Nouveau mot de passe' }}</h1>
        <p>
          @if (l.invitation) {
            {{ l.entreprise }} vous invite à gérer ses écrans. Choisissez votre mot de passe.
          } @else {
            Choisissez un nouveau mot de passe pour votre compte {{ l.entreprise }}.
          }
        </p>
        <form ngNativeValidate (submit)="choisir($event)">
          <p>
            <label for="email">Adresse e-mail</label>
            <input id="email" type="email" [value]="l.email" readonly autocomplete="username" />
          </p>
          <p>
            <label for="mot-de-passe">Mot de passe</label>
            <input
              id="mot-de-passe"
              type="password"
              [formControl]="motDePasse"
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
            Enregistrer et entrer
          </button>
        </form>
      } @else if (lecture.erreur()) {
        <h1>Lien inutilisable</h1>
        <p role="alert">{{ lecture.erreur() }}</p>
        <p><a routerLink="/">Aller à la page de connexion</a></p>
      }
    </app-porte>
  `,
})
export class Bienvenue {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly session = inject(SessionService);
  private readonly jeton = inject(ActivatedRoute).snapshot.fragment ?? '';
  protected readonly lien = signal<Lien | null>(null);
  protected readonly lecture = new Envoi();
  protected readonly envoi = new Envoi();
  protected readonly motDePasse = new FormControl('', { nonNullable: true });

  constructor() {
    if (!this.session.etat()) this.session.charger();
    this.lecture.lancer(async () => {
      this.lien.set(await firstValueFrom(this.http.post<Lien>('/api/lien', { jeton: this.jeton })));
    });
  }

  protected async choisir(evenement: Event) {
    evenement.preventDefault();
    const choisi = await this.envoi.lancer(() =>
      this.session.envoyer('lien/mot-de-passe', {
        jeton: this.jeton,
        motDePasse: this.motDePasse.value,
      }),
    );
    if (choisi) await this.router.navigateByUrl('/', { replaceUrl: true });
  }
}
