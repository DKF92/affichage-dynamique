import { Component, inject, signal } from '@angular/core';
import type { Media } from '../../../../commun/contenu';
import { Confirmation } from '../confirmation';
import { Envoi } from '../envoi';
import { Fenetre } from '../fenetre';
import { Icone } from '../icone';
import { ecrireDuree, GrilleMedias } from './grille-medias';
import { FICHIERS_ACCEPTES, MediasService } from './medias.service';

// Toutes les images et vidéos de l'entreprise.
@Component({
  selector: 'app-mediatheque',
  imports: [Fenetre, GrilleMedias, Icone],
  templateUrl: './mediatheque.html',
  host: {
    '(dragover)': '$event.preventDefault(); survol.set(true)',
    '(dragleave)': 'survol.set(false)',
    '(drop)': 'deposer($event)',
    '[class.survol]': 'survol()',
  },
  styles: `
    :host {
      display: block;
      min-height: calc(100dvh - 112px);
      border-radius: var(--rayon);
    }
    :host(.survol) {
      outline: 3px dashed var(--marque);
      outline-offset: 14px;
    }
    app-fenetre {
      --largeur-fenetre: 860px;
    }
    .apercu {
      display: block;
      max-width: 100%;
      max-height: 65dvh;
      margin: 0 auto;
      border-radius: 12px;
    }
    .details {
      margin: 16px 0 0;
      color: var(--encre-douce);
      text-align: center;
    }
  `,
})
export class Mediatheque {
  private readonly confirmation = inject(Confirmation);
  protected readonly service = inject(MediasService);
  protected readonly suppression = new Envoi();
  protected readonly survol = signal(false);
  protected readonly ouvert = signal<Media | null>(null);
  protected readonly acceptes = FICHIERS_ACCEPTES;

  protected ajouter(champ: HTMLInputElement) {
    this.envoyer([...(champ.files ?? [])]);
    champ.value = ''; // permet de choisir deux fois de suite le même fichier
  }

  protected deposer(e: DragEvent) {
    e.preventDefault();
    this.survol.set(false);
    this.envoyer([...(e.dataTransfer?.files ?? [])]);
  }

  private envoyer(fichiers: File[]) {
    for (const fichier of fichiers) void this.service.ajouter(fichier);
  }

  protected async supprimer(media: Media) {
    const { id, nom, etat } = media;
    if (etat !== 'echec') {
      const [usage] = this.service.usages(media);
      if (usage) {
        this.suppression.erreur.set(
          `« ${nom} » est montré par l'affichage « ${usage} ». Retirez-le d'abord de cet affichage.`,
        );
        return;
      }
      const accord = await this.confirmation.demander({
        titre: `Supprimer « ${nom} » ?`,
        texte:
          "Le fichier est effacé définitivement. L'original, sur votre appareil, ne change pas.",
        action: 'Supprimer',
        danger: true,
      });
      if (!accord) return;
    }
    await this.suppression.lancer(() => this.service.supprimer(id));
  }

  protected details({ largeur, hauteur, duree, poids }: Media) {
    const Mo = poids / 1024 ** 2;
    const taille =
      Mo < 0.1 ? 'moins de 0,1' : Mo.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
    return [`${largeur} × ${hauteur}`, duree ? ecrireDuree(duree) : '', `${taille} Mo`]
      .filter(Boolean)
      .join(' · ');
  }
}
