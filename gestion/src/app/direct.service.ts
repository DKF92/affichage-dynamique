import { computed, effect, inject, Injectable, signal } from '@angular/core';
import type { Contenu } from '../../../commun/contenu';
import { ouvrirDirect } from '../../../commun/direct';
import { SessionService } from './session.service';

// Ce que le serveur envoie en direct, disponible sous forme de signaux.
@Injectable({ providedIn: 'root' })
export class DirectService {
  private readonly session = inject(SessionService);
  readonly contenu = signal<Contenu | null>(null); // contenu montré par les écrans
  readonly ecrans = signal(0);
  readonly relie = signal(false);

  constructor() {
    const personne = computed(() => this.session.moi()?.id);
    // Ouvre la liaison à la connexion, la ferme et oublie tout à la déconnexion.
    effect((nettoyer) => {
      if (!personne()) return;
      const fermer = ouvrirDirect('gestion', {
        contenu: (contenu) => this.contenu.set(contenu),
        postes: ({ ecrans }) => this.ecrans.set(ecrans),
        etat: (relie) => {
          this.relie.set(relie);
          if (!relie) this.session.verifier();
        },
      });
      nettoyer(() => {
        fermer();
        this.contenu.set(null);
        this.ecrans.set(0);
        this.relie.set(false);
      });
    });
  }
}
