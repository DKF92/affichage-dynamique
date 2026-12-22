import { Body, Controller, HttpCode, Patch, Post } from '@nestjs/common';
import { Moi } from './acces.guard.js';
import { ChangerMotDePasseDto, ModifierCompteDto } from './comptes.dto.js';
import { ComptesService } from './comptes.service.js';
import { FreinsService } from './freins.service.js';
import { type Connecte, SessionsService } from './sessions.service.js';

// Ce que chacun peut changer sur son propre compte, quel que soit son rôle.
@Controller('api/compte')
export class CompteController {
  constructor(
    private readonly comptes: ComptesService,
    private readonly sessions: SessionsService,
    private readonly freins: FreinsService,
  ) {}

  @Patch()
  @HttpCode(204)
  async modifier(@Moi() moi: Connecte, @Body() saisie: ModifierCompteDto) {
    if (saisie.motDePasse) this.freins.compter(`compte ${moi.id}`, 10);
    await this.comptes.modifierCompte(moi, saisie);
  }

  @Post('mot-de-passe')
  @HttpCode(204)
  async changerMotDePasse(@Moi() moi: Connecte, @Body() saisie: ChangerMotDePasseDto) {
    this.freins.compter(`compte ${moi.id}`, 10);
    await this.comptes.changerMotDePasse(moi, saisie);
  }

  @Post('deconnecter-autres')
  @HttpCode(204)
  async deconnecterAutres(@Moi() moi: Connecte) {
    await this.sessions.fermerToutes(moi.id, moi.session);
  }
}
