import { randomInt } from 'node:crypto';
import {
  HttpException,
  Injectable,
  type MessageEvent,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { Observable, type Subscriber } from 'rxjs';

const DUREE_CODE = 10 * 60_000;
const INTERVALLE_SIGNAL = 5_000;
const MAXIMUM_PAR_ADRESSE = 50; // écrans en attente sur un même réseau
const MAXIMUM = 5_000;

// Sans voyelles ni caractères qui se ressemblent (0 et O, 1 et I) : facile à recopier d'un écran.
const CARACTERES = '23456789BCDFGHJKMNPQRSTVWXZ';
export const CODE = new RegExp(`^[${CARACTERES}]{6}$`);

interface Attente {
  code: string;
  fin: number;
  empreinte: string;
  ip: string;
  adresse: (code: string) => string;
}

// Les écrans qui montrent un QR code et attendent qu'une personne connectée les accepte.
// Un code n'existe que tant que son écran est allumé et relié au serveur. Gardé en mémoire : après un
// redémarrage, chaque écran reçoit simplement un nouveau code.
@Injectable()
export class InstallationsService implements OnApplicationShutdown {
  private readonly attentes = new Map<Subscriber<MessageEvent>, Attente>();
  private readonly signal = setInterval(() => {
    for (const [liaison, attente] of [...this.attentes]) {
      if (attente.fin < Date.now()) this.donnerCode(liaison, attente);
      else liaison.next({ type: 'signal', data: {} });
    }
  }, INTERVALLE_SIGNAL);

  // Envoie un code à l'écran, puis un nouveau avant qu'il n'expire. Se termine quand l'écran est relié.
  attendre(
    empreinte: string,
    ip: string,
    adresse: (code: string) => string,
  ): Observable<MessageEvent> {
    const voisins = [...this.attentes.values()].filter((a) => a.ip === ip).length;
    if (voisins >= MAXIMUM_PAR_ADRESSE || this.attentes.size >= MAXIMUM) {
      throw new HttpException("Trop d'écrans attendent déjà d'être reliés.", 429);
    }
    return new Observable((liaison) => {
      const attente = { code: '', fin: 0, empreinte, ip, adresse };
      this.attentes.set(liaison, attente);
      this.donnerCode(liaison, attente);
      return () => this.attentes.delete(liaison);
    });
  }

  private donnerCode(liaison: Subscriber<MessageEvent>, attente: Attente) {
    const pris = new Set([...this.attentes.values()].map((a) => a.code));
    do {
      attente.code = Array.from({ length: 6 }, () => CARACTERES[randomInt(CARACTERES.length)]).join(
        '',
      );
    } while (pris.has(attente.code));
    attente.fin = Date.now() + DUREE_CODE;
    const { code, adresse } = attente;
    liaison.next({ type: 'installation', data: { code, adresse: adresse(code) } });
  }

  // Un code ne sert qu'une fois. Retourne l'empreinte de la clé de l'écran.
  prendre(code: string): string | null {
    for (const attente of this.attentes.values()) {
      if (attente.code !== code || attente.fin < Date.now()) continue;
      attente.code = '';
      return attente.empreinte;
    }
    return null;
  }

  // L'écran vient d'être relié : sa liaison continue avec son affiche (voir direct.controller.ts).
  terminer(empreinte: string) {
    for (const [liaison, attente] of [...this.attentes]) {
      if (attente.empreinte === empreinte) liaison.complete();
    }
  }

  onApplicationShutdown() {
    clearInterval(this.signal);
  }
}
