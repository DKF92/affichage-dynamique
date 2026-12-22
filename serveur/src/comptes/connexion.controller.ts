import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { adressePublique, inscriptionsOuvertes } from '../reglages.js';
import { Moi, Public, type Requete } from './acces.guard.js';
import { ChoisirMotDePasseDto, ConnexionDto, InscriptionDto, LienDto } from './comptes.dto.js';
import { ComptesService } from './comptes.service.js';
import { DROITS } from './droits.js';
import { FreinsService } from './freins.service.js';
import { type Connecte, SessionsService } from './sessions.service.js';

// La demande vient-elle de l'ordinateur qui fait tourner l'application ?
function surPlace(req: Requete) {
  return (
    !adressePublique() &&
    !req.headers['x-forwarded-for'] &&
    /^(::ffff:)?127\.|^::1$/.test(req.socket.remoteAddress ?? '')
  );
}

@Public()
@Controller('api')
export class ConnexionController {
  constructor(
    private readonly comptes: ComptesService,
    private readonly sessions: SessionsService,
    private readonly freins: FreinsService,
  ) {}

  // Première demande de la page de gestion : qui est connecté, sinon que proposer ?
  @Get('session')
  async session(@Req() req: Requete) {
    if (req.moi) {
      const { session: _, ...moi } = req.moi;
      return { moi: { ...moi, droits: DROITS[moi.role] } };
    }
    const premier = await this.comptes.aucunCompte();
    return {
      moi: null,
      premier,
      inscription: inscriptionsOuvertes() || (premier && surPlace(req)),
    };
  }

  @Post('inscription')
  @HttpCode(204)
  async inscrire(
    @Body() saisie: InscriptionDto,
    @Req() req: Requete,
    @Res({ passthrough: true }) res: Response,
  ) {
    // Sinon, n'importe qui sur le même Wi-Fi pourrait prendre l'application avant son propriétaire.
    if (!inscriptionsOuvertes() && !surPlace(req)) {
      throw new ForbiddenException(
        "Le premier compte se crée depuis l'ordinateur qui fait tourner l'application.",
      );
    }
    this.freins.compter(`inscription ${req.ip}`, 10);
    await this.sessions.ouvrir(res, await this.comptes.inscrire(saisie, !inscriptionsOuvertes()));
  }

  @Post('connexion')
  @HttpCode(204)
  async connecter(
    @Body() saisie: ConnexionDto,
    @Req() req: Requete,
    @Res({ passthrough: true }) res: Response,
  ) {
    const cle = `connexion ${req.ip} ${saisie.email}`;
    this.freins.compter(cle, 8);
    this.freins.compter(`connexion ${req.ip}`, 60);
    this.freins.compter(`connexion ${saisie.email}`, 100); // essais répartis sur plusieurs adresses
    const id = await this.comptes.connecter(saisie);
    this.freins.oublier(cle);
    await this.sessions.ouvrir(res, id);
  }

  @Post('deconnexion')
  @HttpCode(204)
  async deconnecter(@Moi() moi: Connecte | null, @Res({ passthrough: true }) res: Response) {
    if (moi) await this.sessions.fermer(res, moi.session);
  }

  @Post('lien')
  @HttpCode(200)
  async lireLien(@Body() { jeton }: LienDto, @Req() req: Requete) {
    this.freins.compter(`lien ${req.ip}`, 60);
    const { id: _, ...lien } = await this.comptes.lireLien(jeton);
    return lien;
  }

  @Post('lien/mot-de-passe')
  @HttpCode(204)
  async utiliserLien(
    @Body() saisie: ChoisirMotDePasseDto,
    @Req() req: Requete,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.freins.compter(`lien ${req.ip}`, 60);
    await this.sessions.ouvrir(res, await this.comptes.utiliserLien(saisie));
  }
}
