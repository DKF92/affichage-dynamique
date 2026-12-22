import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { Affichage } from '../../../../commun/contenu';
import { Confirmation } from '../confirmation';
import { DirectService } from '../direct.service';
import { Envoi } from '../envoi';
import { Fenetre } from '../fenetre';
import { Icone } from '../icone';
import { CarteAffichage } from './carte-affichage';
import { Lien } from './lien';

// La fenêtre qui demande un nom sert à trois choses.
interface Nommage {
  action: 'creer' | 'renommer' | 'dupliquer';
  affichage?: Affichage;
  titre: string;
  nom: string;
  bouton: string;
}

// Tous les affichages de l'entreprise. Chacun a son contenu, son lien et ses écrans.
@Component({
  selector: 'app-affichages',
  imports: [CarteAffichage, Fenetre, Icone, Lien, RouterLink],
  templateUrl: './affichages.html',
  styles: `
    .actions {
      display: flex;
      gap: 8px;
      margin-top: auto;
    }
    .actions .bouton:not(.icone) {
      flex: auto;
      padding-inline: 8px;
      white-space: nowrap;
    }
    .gestion {
      display: flex;
      justify-content: flex-end;
      margin: 8px -10px -12px 0;
    }
    form .choix {
      display: flex;
      gap: 10px;
      justify-content: flex-end;
      margin-top: 20px;
    }
  `,
})
export class Affichages {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly confirmation = inject(Confirmation);
  protected readonly direct = inject(DirectService);

  protected readonly suppression = new Envoi();
  protected readonly enregistrement = new Envoi();
  protected readonly nommage = signal<Nommage | null>(null);
  private readonly idLien = signal<string | null>(null);
  protected readonly lien = computed(() =>
    this.direct.affichages()?.find((a) => a.id === this.idLien()),
  );

  protected montrerLien(affichage: Affichage | null) {
    this.idLien.set(affichage?.id ?? null);
  }

  protected creer() {
    this.nommer({ action: 'creer', titre: 'Nouvel affichage', nom: '', bouton: 'Créer' });
  }
  protected renommer(affichage: Affichage) {
    const { nom } = affichage;
    this.nommer({ action: 'renommer', affichage, titre: 'Renommer', nom, bouton: 'Enregistrer' });
  }
  protected dupliquer(affichage: Affichage) {
    const nom = `${affichage.nom.slice(0, 72)} (copie)`;
    const titre = `Dupliquer « ${affichage.nom} »`;
    this.nommer({ action: 'dupliquer', affichage, titre, nom, bouton: 'Dupliquer' });
  }
  private nommer(nommage: Nommage) {
    this.enregistrement.erreur.set('');
    this.nommage.set(nommage);
  }

  protected async enregistrer(nom: string) {
    const { action, affichage } = this.nommage()!;
    let cree: Affichage | undefined;
    const reussi = await this.enregistrement.lancer(async () => {
      if (action === 'renommer') {
        await firstValueFrom(this.http.patch(`/api/affichages/${affichage!.id}`, { nom }));
        return;
      }
      const saisie = { nom, copieDe: affichage?.id };
      cree = await firstValueFrom(this.http.post<Affichage>('/api/affichages', saisie));
      this.direct.ajouter(cree);
    });
    if (!reussi) return;
    this.nommage.set(null);
    // Un affichage vierge se remplit tout de suite.
    if (action === 'creer') await this.router.navigate(['/affichages', cree!.id]);
  }

  protected async supprimer({ id, nom }: Affichage) {
    const n = this.direct.ecrans()[id] ?? 0;
    const arret =
      n > 1 ? `Ses ${n} écrans connectés s'arrêtent. ` : n ? "Son écran s'arrête. " : '';
    const accord = await this.confirmation.demander({
      titre: `Supprimer « ${nom} » ?`,
      texte: `${arret}Son contenu et son lien sont perdus définitivement.`,
      action: 'Supprimer',
      danger: true,
    });
    if (!accord) return;
    await this.suppression.lancer(async () => {
      await firstValueFrom(this.http.delete(`/api/affichages/${id}`));
    });
  }
}
