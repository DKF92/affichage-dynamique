import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Redirect,
  Req,
} from '@nestjs/common';
import { Droit, Moi, Public, type Requete } from '../comptes/acces.guard.js';
import type { Connecte } from '../comptes/sessions.service.js';
import { adressesEcrans } from '../reseau/adresses.js';
import { CreerAffichageDto, NommerAffichageDto } from './affichages.dto.js';
import { AffichagesService } from './affichages.service.js';

// La liste elle-même arrive en direct dans la page de gestion : voir direct.controller.ts.
@Controller()
export class AffichagesController {
  constructor(private readonly affichages: AffichagesService) {}

  @Post('api/affichages')
  @Droit('publier')
  async creer(@Moi() moi: Connecte, @Body() saisie: CreerAffichageDto) {
    const { id } = await this.affichages.creer(moi, saisie);
    return { id };
  }

  @Patch('api/affichages/:id')
  @Droit('publier')
  @HttpCode(204)
  async renommer(
    @Moi() moi: Connecte,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { nom }: NommerAffichageDto,
  ) {
    await this.affichages.renommer(moi, id, nom);
  }

  @Delete('api/affichages/:id')
  @Droit('publier')
  @HttpCode(204)
  async supprimer(@Moi() moi: Connecte, @Param('id', ParseUUIDPipe) id: string) {
    await this.affichages.supprimer(moi, id);
  }

  @Get('api/affichages/:id/lien')
  @Droit('ecrans')
  async lien(@Moi() moi: Connecte, @Param('id', ParseUUIDPipe) id: string, @Req() req: Requete) {
    const { cle, sansCle } = await this.affichages.acces(moi, id);
    return { cle, sansCle, adresses: adressesEcrans(req).map((a) => `${a}/e/${cle}`) };
  }

  @Post('api/affichages/:id/nouveau-lien')
  @Droit('administrer')
  @HttpCode(204)
  async changerLien(@Moi() moi: Connecte, @Param('id', ParseUUIDPipe) id: string) {
    await this.affichages.changerCle(moi, id);
  }

  // Adresse courte, à scanner ou à taper sur une télévision.
  @Get('e/:cle')
  @Public()
  @Redirect()
  ouvrirEcran(@Param('cle') cle: string) {
    return { url: `/ecran/?cle=${encodeURIComponent(cle.toLowerCase())}` };
  }
}
