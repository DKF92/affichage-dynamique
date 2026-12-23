import {
  Controller,
  type MessageEvent,
  Query,
  Req,
  Sse,
  UnauthorizedException,
} from '@nestjs/common';
import { concat, defer, EMPTY, type Observable, of, switchAll } from 'rxjs';
import { AffichagesService } from '../affichages/affichages.service.js';
import { Public, type Requete } from '../comptes/acces.guard.js';
import { empreinteJeton } from '../comptes/secrets.js';
import { EcransService } from '../ecrans/ecrans.service.js';
import { InstallationsService } from '../ecrans/installations.service.js';
import { adressePourAutrui } from '../reseau/adresses.js';
import { DirectService } from './direct.service.js';
import { programmeEcran } from './programme-ecran.js';

const CLE_ECRAN = /^[\w-]{43}$/; // inventée par l'écran : 32 octets au hasard

@Controller('api/direct')
export class DirectController {
  constructor(
    private readonly direct: DirectService,
    private readonly affichages: AffichagesService,
    private readonly ecrans: EcransService,
    private readonly installations: InstallationsService,
  ) {}

  // Liaison qui reste ouverte : le serveur y envoie chaque changement (Server-Sent Events).
  // Un écran donne sa clé, ou celle d'un lien ; la page de gestion, elle, exige d'être connecté.
  @Sse()
  @Public()
  async ouvrir(
    @Req() req: Requete,
    @Query('role') role?: string,
    @Query('cle') cle?: string,
  ): Promise<Observable<MessageEvent>> {
    if (role === 'ecran') {
      const programme = { type: 'programme', data: { numero: await programmeEcran() } };
      if (cle && CLE_ECRAN.test(cle)) {
        return concat(of(programme), (await this.ecrans.ouvrir(cle)) ?? this.installer(cle, req));
      }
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
    const { moi } = req;
    if (!moi) throw new UnauthorizedException('Connectez-vous pour continuer.');
    const { entrepriseId, id: utilisateurId, session } = moi;
    await this.affichages.charger(entrepriseId);
    const suite = this.direct.ouvrir(
      { role: 'gestion', entrepriseId, utilisateurId, session },
      () => ({ type: 'affichages', data: this.affichages.lister(entrepriseId) }),
    );
    return this.ecrans.avecListe(entrepriseId, suite);
  }

  // L'écran montre un QR code. Dès qu'il est relié, son affiche arrive par la même liaison.
  private installer(cle: string, req: Requete): Observable<MessageEvent> {
    const gestion = adressePourAutrui(req);
    const attente = this.installations.attendre(
      empreinteJeton(cle),
      req.ip ?? '',
      (code) => `${gestion}/ecrans/ajouter?code=${code}`,
    );
    const affiche = defer(async () => (await this.ecrans.ouvrir(cle)) ?? EMPTY);
    return concat(attente, affiche.pipe(switchAll()));
  }
}
