import { Injectable, type MessageEvent, type OnApplicationShutdown } from '@nestjs/common';
import { Observable, type Subscriber } from 'rxjs';

export type Role = 'ecran' | 'gestion';

const INTERVALLE_SIGNAL = 15_000;

// Garde la liste des postes connectés et leur envoie les nouveautés.
@Injectable()
export class DirectService implements OnApplicationShutdown {
  private readonly postes = new Map<Subscriber<MessageEvent>, Role>();
  // Signal régulier : il permet à chaque poste de repérer une liaison coupée.
  private readonly signal = setInterval(() => this.diffuser('signal', {}), INTERVALLE_SIGNAL);

  ouvrir(role: Role, contenu: object): Observable<MessageEvent> {
    return new Observable((poste) => {
      this.postes.set(poste, role);
      poste.next({ type: 'contenu', data: contenu });
      this.diffuser('postes', this.compter());
      return () => {
        this.postes.delete(poste);
        this.diffuser('postes', this.compter());
      };
    });
  }

  diffuser(type: string, data: object) {
    for (const poste of [...this.postes.keys()]) poste.next({ type, data });
  }

  compter() {
    return { ecrans: [...this.postes.values()].filter((role) => role === 'ecran').length };
  }

  onApplicationShutdown() {
    clearInterval(this.signal);
  }
}
