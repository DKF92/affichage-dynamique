import { DatePipe } from '@angular/common';
import { httpResource, HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { Confirmation } from './confirmation';
import { Copier } from './copier';
import { Envoi } from './envoi';
import { Icone } from './icone';
import { type Role, SessionService } from './session.service';

interface Membre {
  id: string;
  nom: string;
  email: string;
  role: Role;
  enAttente: boolean;
}

@Component({
  selector: 'app-equipe',
  imports: [ReactiveFormsModule, DatePipe, Copier, Icone],
  templateUrl: './equipe.html',
  styleUrl: './equipe.css',
})
export class Equipe {
  private readonly http = inject(HttpClient);
  private readonly confirmation = inject(Confirmation);
  protected readonly session = inject(SessionService);
  protected readonly membres = httpResource<Membre[]>(() => '/api/equipe', { defaultValue: [] });
  protected readonly journal = httpResource<
    { id: number; quand: string; qui: string; action: string }[]
  >(() => '/api/journal', { defaultValue: [] });

  protected readonly roles: { valeur: Role; nom: string; aide: string }[] = [
    { valeur: 'lecteur', nom: 'Lecteur', aide: 'voit ce que montrent les écrans' },
    { valeur: 'editeur', nom: 'Éditeur', aide: "change l'affichage et relie des écrans" },
    {
      valeur: 'administrateur',
      nom: 'Administrateur',
      aide: "gère aussi l'équipe et l'entreprise",
    },
  ];
  protected readonly invitation = new FormGroup({
    nom: new FormControl('', { nonNullable: true }),
    email: new FormControl('', { nonNullable: true }),
    role: new FormControl<Role>('editeur', { nonNullable: true }),
  });
  protected readonly envoi = new Envoi(); // invitation
  protected readonly action = new Envoi(); // rôle, lien, retrait
  protected readonly lien = signal<{ adresse: string; membre: Membre; courriel: string } | null>(
    null,
  );

  protected initiale(nom: string) {
    return nom.trim().charAt(0).toUpperCase();
  }

  protected async inviter() {
    await this.envoi.lancer(async () => {
      const saisie = this.invitation.getRawValue();
      const { lien } = await firstValueFrom(
        this.http.post<{ lien: string }>('/api/equipe', saisie),
      );
      this.montrerLien(lien, { ...saisie, id: '', enAttente: true });
      this.invitation.reset();
      this.actualiser();
    });
  }

  protected async nouveauLien(membre: Membre) {
    await this.action.lancer(async () => {
      const { lien } = await firstValueFrom(
        this.http.post<{ lien: string }>(`/api/equipe/${membre.id}/lien`, {}),
      );
      this.montrerLien(lien, membre);
      this.actualiser();
    });
  }

  protected async changerRole(membre: Membre, liste: HTMLSelectElement) {
    const role = liste.value as Role;
    const accepte = await this.action.lancer(async () => {
      await firstValueFrom(this.http.patch(`/api/equipe/${membre.id}`, { role }));
      this.actualiser();
      return `Rôle de ${membre.nom} modifié.`;
    });
    if (!accepte) liste.value = membre.role;
  }

  protected async retirer(membre: Membre) {
    const accord = await this.confirmation.demander({
      titre: `Retirer ${membre.nom} de l'équipe ?`,
      texte: "Son accès s'arrête tout de suite.",
      action: 'Retirer',
      danger: true,
    });
    if (!accord) return;
    await this.action.lancer(async () => {
      await firstValueFrom(this.http.delete(`/api/equipe/${membre.id}`));
      if (this.lien()?.membre.email === membre.email) this.lien.set(null);
      this.actualiser();
      return `${membre.nom} ne fait plus partie de l'équipe.`;
    });
  }

  private montrerLien(adresse: string, membre: Membre) {
    const { entreprise } = this.session.moi()!;
    const objet = membre.enAttente
      ? `Invitation à gérer les écrans de ${entreprise}`
      : 'Votre nouveau mot de passe';
    const texte = `Bonjour ${membre.nom},\n\nOuvrez ce lien pour choisir votre mot de passe :\n${adresse}\n`;
    const courriel =
      `mailto:${encodeURIComponent(membre.email)}` +
      `?subject=${encodeURIComponent(objet)}&body=${encodeURIComponent(texte)}`;
    this.lien.set({ adresse, membre, courriel });
  }

  private actualiser() {
    this.membres.reload();
    this.journal.reload();
  }
}
