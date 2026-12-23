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
import { ModifierEcranDto, RelierEcranDto } from './ecrans.dto.js';
import { EcransService } from './ecrans.service.js';

// La liste elle-même arrive en direct dans la page de gestion : voir direct.controller.ts.
@Controller()
export class EcransController {
  constructor(private readonly ecrans: EcransService) {}

  // Ce qu'il faut taper sur un écran à installer. Plusieurs réponses si le serveur a plusieurs réseaux.
  @Get('api/ecrans/adresses')
  @Droit('ecrans')
  adresses(@Req() req: Requete) {
    return adressesEcrans(req).map((adresse) => `${adresse}/tv`);
  }

  @Post('api/ecrans')
  @Droit('ecrans')
  @HttpCode(204)
  async relier(@Moi() moi: Connecte, @Body() saisie: RelierEcranDto) {
    await this.ecrans.relier(moi, saisie);
  }

  @Patch('api/ecrans/:id')
  @Droit('ecrans')
  @HttpCode(204)
  async modifier(
    @Moi() moi: Connecte,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() saisie: ModifierEcranDto,
  ) {
    await this.ecrans.modifier(moi, id, saisie);
  }

  @Delete('api/ecrans/:id')
  @Droit('ecrans')
  @HttpCode(204)
  async couper(@Moi() moi: Connecte, @Param('id', ParseUUIDPipe) id: string) {
    await this.ecrans.couper(moi, id);
  }

  // La plus courte adresse possible, à taper avec une télécommande.
  @Get('tv')
  @Public()
  @Redirect('/ecran/?installer')
  installer() {}
}
