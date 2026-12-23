import { Injectable, type MessageEvent, type OnApplicationShutdown } from '@nestjs/common';
import { Observable, type Subscriber } from 'rxjs';

export interface Poste {
  role: 'ecran' | 'gestion';
  entrepriseId: string;
  affichageId?: string; // seulement pour « ecran »
  ecranId?: string; // seulement pour un écran installé avec sa propre clé
  utilisateurId?: string; // seulement pour « gestion »
  session?: string;
}

const INTERVALLE_SIGNAL = 5_000;

// Garde la liste des postes connectés et leur envoie les nouveautés de leur entreprise.
@Injectable()
export class DirectService implements OnApplicationShutdown {
  private readonly postes = new Map<Subscriber<MessageEvent>, Poste>();
  // Signal régulier : il permet à chaque poste de repérer une liaison coupée.
  private readonly signal = setInterval(() => {
    for (const liaison of [...this.postes.keys()]) liaison.next({ type: 'signal', data: {} });
  }, INTERVALLE_SIGNAL);

  // `premier` est lu au moment de l'abonnement, pour ne manquer aucun changement entre les deux.
  ouvrir(poste: Poste, premier: () => MessageEvent): Observable<MessageEvent> {
    return new Observable((liaison) => {
      this.postes.set(liaison, poste);
      liaison.next(premier());
      this.annoncerPostes(poste.entrepriseId);
      return () => {
        this.postes.delete(liaison);
        this.annoncerPostes(poste.entrepriseId);
      };
    });
  }

  diffuser(critere: (poste: Poste) => boolean, type: string, data: object) {
    for (const [liaison, poste] of [...this.postes]) {
      if (critere(poste)) liaison.next({ type, data });
    }
  }

  couper(critere: (poste: Poste) => boolean) {
    for (const [liaison, poste] of [...this.postes]) if (critere(poste)) liaison.complete();
  }

  // Donne un autre affichage à un écran installé, sans couper sa liaison.
  placer(ecranId: string, affichageId: string | undefined, premier: MessageEvent) {
    for (const [liaison, poste] of [...this.postes]) {
      if (poste.ecranId !== ecranId || poste.affichageId === affichageId) continue;
      poste.affichageId = affichageId;
      liaison.next(premier);
      this.annoncerPostes(poste.entrepriseId);
    }
  }

  // Écrans installés qui sont connectés en ce moment.
  ecransConnectes(entrepriseId: string): Set<string> {
    const connectes = new Set<string>();
    for (const { entrepriseId: entreprise, ecranId } of this.postes.values()) {
      if (ecranId && entreprise === entrepriseId) connectes.add(ecranId);
    }
    return connectes;
  }

  // Nombre d'écrans connectés, par affichage.
  compter(entrepriseId: string): Record<string, number> {
    const nombres: Record<string, number> = {};
    for (const { entrepriseId: entreprise, affichageId } of this.postes.values()) {
      if (affichageId && entreprise === entrepriseId) {
        nombres[affichageId] = (nombres[affichageId] ?? 0) + 1;
      }
    }
    return nombres;
  }

  private annoncerPostes(entrepriseId: string) {
    this.diffuser(
      (poste) => poste.role === 'gestion' && poste.entrepriseId === entrepriseId,
      'postes',
      this.compter(entrepriseId),
    );
  }

  onApplicationShutdown() {
    clearInterval(this.signal);
  }
}
