import { Body, Controller, Get, HttpCode, Param, Patch, Post, Redirect, Req } from '@nestjs/common';
import { Droit, Moi, Public, type Requete } from '../comptes/acces.guard.js';
import { ModifierEntrepriseDto } from '../comptes/comptes.dto.js';
import { JournalService } from '../comptes/journal.service.js';
import type { Connecte } from '../comptes/sessions.service.js';
import { adressesEcrans } from '../reseau/adresses.js';
import { EntrepriseService } from './entreprise.service.js';

@Controller()
export class EntrepriseController {
  constructor(
    private readonly entreprise: EntrepriseService,
    private readonly journal: JournalService,
  ) {}

  @Patch('api/entreprise')
  @Droit('administrer')
  @HttpCode(204)
  async renommer(@Moi() moi: Connecte, @Body() { nom }: ModifierEntrepriseDto) {
    await this.entreprise.renommer(moi, nom);
  }

  @Get('api/journal')
  @Droit('administrer')
  lireJournal(@Moi() moi: Connecte) {
    return this.journal.lire(moi.entrepriseId);
  }

  @Get('api/ecrans')
  @Droit('ecrans')
  async ecrans(@Moi() moi: Connecte, @Req() req: Requete) {
    const { cle, sansCle } = await this.entreprise.acces(moi.entrepriseId);
    return { cle, sansCle, adresses: adressesEcrans(req).map((a) => `${a}/e/${cle}`) };
  }

  @Post('api/ecrans/nouvelle-cle')
  @Droit('administrer')
  @HttpCode(204)
  async changerCle(@Moi() moi: Connecte) {
    await this.entreprise.changerCle(moi);
  }

  // Adresse courte, à taper sur une télévision.
  @Get('e/:cle')
  @Public()
  @Redirect()
  ouvrirEcran(@Param('cle') cle: string) {
    return { url: `/ecran/?cle=${encodeURIComponent(cle.toLowerCase())}` };
  }
}
