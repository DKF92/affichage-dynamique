import { HttpException, Injectable, type OnApplicationShutdown } from '@nestjs/common';

const DUREE = 15 * 60_000;

// Limite le nombre d'essais, pour empêcher de deviner un mot de passe en insistant.
// Gardé en mémoire : à déplacer dans la base si l'application tourne un jour sur plusieurs serveurs.
@Injectable()
export class FreinsService implements OnApplicationShutdown {
  private readonly essais = new Map<string, { nombre: number; fin: number }>();
  private readonly menage = setInterval(() => {
    for (const [cle, { fin }] of this.essais) if (fin < Date.now()) this.essais.delete(cle);
  }, 60_000);

  // L'essai est compté avant la vérification : des essais simultanés ne passent pas au travers.
  compter(cle: string, maximum: number) {
    let essai = this.essais.get(cle);
    if (!essai || essai.fin < Date.now()) {
      essai = { nombre: 0, fin: Date.now() + DUREE };
      this.essais.set(cle, essai);
    }
    if (++essai.nombre > maximum) {
      const minutes = Math.ceil((essai.fin - Date.now()) / 60_000);
      throw new HttpException(`Trop d'essais. Réessayez dans ${minutes} min.`, 429);
    }
  }

  oublier(cle: string) {
    this.essais.delete(cle);
  }

  onApplicationShutdown() {
    clearInterval(this.menage);
  }
}
