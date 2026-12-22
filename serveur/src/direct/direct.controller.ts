import {
  Controller,
  type MessageEvent,
  Query,
  Req,
  Sse,
  UnauthorizedException,
} from '@nestjs/common';
import { concat, type Observable, of } from 'rxjs';
import { AffichagesService } from '../affichages/affichages.service.js';
import { Public, type Requete } from '../comptes/acces.guard.js';
import { DirectService } from './direct.service.js';
import { programmeEcran } from './programme-ecran.js';

@Controller('api/direct')
export class DirectController {
  constructor(
    private readonly direct: DirectService,
    private readonly affichages: AffichagesService,
  ) {}

  // Liaison qui reste ouverte : le serveur y envoie chaque changement (Server-Sent Events).
  // Un écran donne la clé d'un affichage ; la page de gestion, elle, exige d'être connecté.
  @Sse()
  @Public()
  async ouvrir(
    @Req() { moi }: Requete,
    @Query('role') role?: string,
    @Query('cle') cle?: string,
  ): Promise<Observable<MessageEvent>> {
    if (role === 'ecran') {
      const programme = { type: 'programme', data: { numero: await programmeEcran() } };
      const ecran = await this.affichages.trouver(cle);
      // L'écran l'explique, puis réessaie après 30 secondes.
      const nonRelie: MessageEvent = { type: 'non-relie', data: {}, retry: 30_000 };
      if (!ecran) return of(programme, nonRelie);
      const { entrepriseId, affichageId } = ecran;
      await this.affichages.charger(entrepriseId);
      const suite = this.direct.ouvrir({ role, entrepriseId, affichageId }, () => {
        const contenu = this.affichages.lire(entrepriseId, affichageId)?.contenu;
        return contenu ? { type: 'contenu', data: contenu } : nonRelie;
      });
      return concat(of(programme), suite);
    }
    if (!moi) throw new UnauthorizedException('Connectez-vous pour continuer.');
    const { entrepriseId, id: utilisateurId, session } = moi;
    await this.affichages.charger(entrepriseId);
    return this.direct.ouvrir({ role: 'gestion', entrepriseId, utilisateurId, session }, () => ({
      type: 'affichages',
      data: this.affichages.lister(entrepriseId),
    }));
  }
}
