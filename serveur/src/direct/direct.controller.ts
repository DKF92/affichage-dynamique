import {
  Controller,
  type MessageEvent,
  Query,
  Req,
  Sse,
  UnauthorizedException,
} from '@nestjs/common';
import { type Observable, of } from 'rxjs';
import { Public, type Requete } from '../comptes/acces.guard.js';
import { ContenuService } from '../contenu/contenu.service.js';
import { EntrepriseService } from '../entreprise/entreprise.service.js';
import { DirectService, type Poste } from './direct.service.js';

@Controller('api/direct')
export class DirectController {
  constructor(
    private readonly direct: DirectService,
    private readonly contenu: ContenuService,
    private readonly entreprise: EntrepriseService,
  ) {}

  // Liaison qui reste ouverte : le serveur y envoie chaque changement (Server-Sent Events).
  // Un écran donne la clé de l'entreprise ; la page de gestion, elle, exige d'être connecté.
  @Sse()
  @Public()
  async ouvrir(
    @Req() { moi }: Requete,
    @Query('role') role?: string,
    @Query('cle') cle?: string,
  ): Promise<Observable<MessageEvent>> {
    let poste: Poste;
    if (role === 'ecran') {
      const entrepriseId = await this.entreprise.trouver(cle);
      // L'écran l'explique, puis réessaie après 30 secondes.
      if (!entrepriseId) return of({ type: 'non-relie', data: {}, retry: 30_000 });
      poste = { role, entrepriseId };
    } else {
      if (!moi) throw new UnauthorizedException('Connectez-vous pour continuer.');
      const { entrepriseId, id: utilisateurId, session } = moi;
      poste = { role: 'gestion', entrepriseId, utilisateurId, session };
    }
    await this.contenu.charger(poste.entrepriseId);
    return this.direct.ouvrir(poste, () => this.contenu.lire(poste.entrepriseId));
  }
}
