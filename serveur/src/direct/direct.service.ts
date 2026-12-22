import { Injectable, type MessageEvent, type OnApplicationShutdown } from '@nestjs/common';
import { Observable, type Subscriber } from 'rxjs';

export interface Poste {
  role: 'ecran' | 'gestion';
  entrepriseId: string;
  utilisateurId?: string; // seulement pour « gestion »
  session?: string;
}

const INTERVALLE_SIGNAL = 15_000;

// Garde la liste des postes connectés et leur envoie les nouveautés de leur entreprise.
@Injectable()
export class DirectService implements OnApplicationShutdown {
  private readonly postes = new Map<Subscriber<MessageEvent>, Poste>();
  // Signal régulier : il permet à chaque poste de repérer une liaison coupée.
  private readonly signal = setInterval(() => {
    for (const liaison of [...this.postes.keys()]) liaison.next({ type: 'signal', data: {} });
  }, INTERVALLE_SIGNAL);

  // `contenu` est lu au moment de l'abonnement, pour ne manquer aucun changement entre les deux.
  ouvrir(poste: Poste, contenu: () => object): Observable<MessageEvent> {
    return new Observable((liaison) => {
      this.postes.set(liaison, poste);
      liaison.next({ type: 'contenu', data: contenu() });
      this.annoncerPostes(poste.entrepriseId);
      return () => {
        this.postes.delete(liaison);
        this.annoncerPostes(poste.entrepriseId);
      };
    });
  }

  diffuser(entrepriseId: string, type: string, data: object) {
    for (const [liaison, poste] of [...this.postes]) {
      if (poste.entrepriseId === entrepriseId) liaison.next({ type, data });
    }
  }

  couper(critere: (poste: Poste) => boolean) {
    for (const [liaison, poste] of [...this.postes]) if (critere(poste)) liaison.complete();
  }

  compter(entrepriseId: string) {
    const ecrans = [...this.postes.values()].filter(
      (poste) => poste.role === 'ecran' && poste.entrepriseId === entrepriseId,
    ).length;
    return { ecrans };
  }

  private annoncerPostes(entrepriseId: string) {
    this.diffuser(entrepriseId, 'postes', this.compter(entrepriseId));
  }

  onApplicationShutdown() {
    clearInterval(this.signal);
  }
}
