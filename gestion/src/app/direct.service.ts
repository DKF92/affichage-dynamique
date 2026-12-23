import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { Subject } from 'rxjs';
import type { Affichage, Contenu, Ecran, Media } from '../../../commun/contenu';
import { ouvrirDirect } from '../../../commun/direct';
import { SessionService } from './session.service';

// Ce que le serveur envoie en direct, disponible sous forme de signaux.
@Injectable({ providedIn: 'root' })
export class DirectService {
  private readonly session = inject(SessionService);
  readonly affichages = signal<Affichage[] | null>(null); // null : pas encore reçus
  readonly ecrans = signal<Record<string, number>>({}); // écrans connectés, par affichage
  readonly installes = signal<Ecran[] | null>(null); // écrans qui ont leur propre clé
  readonly relie = signal(false);
  // Changements de la médiathèque : voir MediasService, qui en garde la liste.
  readonly media = new Subject<Media>();
  readonly mediaSupprime = new Subject<{ id: string }>();

  constructor() {
    const personne = computed(() => this.session.moi()?.id);
    // Ouvre la liaison à la connexion, la ferme et oublie tout à la déconnexion.
    effect((nettoyer) => {
      if (!personne()) return;
      const fermer = ouvrirDirect('gestion', {
        affichages: (affichages) => this.affichages.set(affichages),
        contenu: ({ affichage, contenu }) => this.recevoir(affichage, contenu),
        postes: (ecrans) => this.ecrans.set(ecrans),
        ecrans: (ecrans) => this.installes.set(ecrans),
        media: (media) => this.media.next(media),
        mediaSupprime: (media) => this.mediaSupprime.next(media),
        etat: (relie) => {
          this.relie.set(relie);
          if (!relie) this.session.verifier();
        },
      });
      nettoyer(() => {
        fermer();
        this.affichages.set(null);
        this.ecrans.set({});
        this.installes.set(null);
        this.relie.set(false);
      });
    });
  }

  // La réponse à une demande et la liaison en direct annoncent la même chose, dans un ordre
  // imprévisible : la version la plus récente l'emporte.
  recevoir(id: string, contenu: Contenu) {
    this.affichages.update(
      (liste) =>
        liste?.map((a) =>
          a.id === id && contenu.version > a.contenu.version ? { ...a, contenu } : a,
        ) ?? null,
    );
  }
  ajouter(affichage: Affichage) {
    this.affichages.update((liste) =>
      !liste || liste.some((a) => a.id === affichage.id) ? liste : [...liste, affichage],
    );
  }
}
