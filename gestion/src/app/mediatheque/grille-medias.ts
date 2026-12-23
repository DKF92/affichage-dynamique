import { Component, computed, inject, input, output, signal } from '@angular/core';
import type { Media } from '../../../../commun/contenu';
import { Icone } from '../icone';
import { MediasService } from './medias.service';

const FILTRES = [
  ['tout', 'Tout'],
  ['image', 'Images'],
  ['video', 'Vidéos'],
] as const;

export const ecrireDuree = (secondes: number) => {
  const s = Math.max(1, Math.round(secondes));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

// La médiathèque en vignettes : fichiers en cours d'envoi, en conversion, puis prêts. Sert à la page
// Médiathèque et, avec `choix`, à prendre un fichier depuis l'éditeur.
@Component({
  selector: 'app-grille-medias',
  imports: [Icone],
  templateUrl: './grille-medias.html',
  styleUrl: './grille-medias.css',
})
export class GrilleMedias {
  protected readonly service = inject(MediasService);
  readonly choix = input(false); // masque la suppression et les problèmes
  readonly ouvrir = output<Media>();
  readonly supprimer = output<Media>();

  protected readonly filtres = FILTRES;
  protected readonly filtre = signal<(typeof FILTRES)[number][0]>('tout');
  protected readonly visibles = computed(() =>
    this.service
      .medias()
      ?.filter(
        ({ type, etat }) =>
          (this.filtre() === 'tout' || type === this.filtre()) &&
          (!this.choix() || etat !== 'echec'),
      ),
  );
  protected readonly duree = ecrireDuree;

  protected etat({ etat, progres }: Media) {
    if (etat === 'attente') return 'En attente';
    return progres ? `Conversion ${progres} %` : 'Conversion…';
  }
}
