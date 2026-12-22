import { Injectable, signal } from '@angular/core';
import type { Contenu } from '../../../commun/contenu';
import { ouvrirDirect } from '../../../commun/direct';

// Ce que le serveur envoie en direct, disponible sous forme de signaux.
@Injectable({ providedIn: 'root' })
export class DirectService {
  readonly contenu = signal<Contenu | null>(null); // contenu montré par les écrans
  readonly ecrans = signal(0);
  readonly relie = signal(false);

  constructor() {
    ouvrirDirect('gestion', {
      contenu: (contenu) => this.contenu.set(contenu),
      postes: ({ ecrans }) => this.ecrans.set(ecrans),
      etat: (relie) => this.relie.set(relie),
    });
  }
}
