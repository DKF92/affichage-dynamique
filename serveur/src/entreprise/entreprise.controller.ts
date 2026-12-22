import { Body, Controller, Get, HttpCode, Patch } from '@nestjs/common';
import { Droit, Moi } from '../comptes/acces.guard.js';
import { ModifierEntrepriseDto } from '../comptes/comptes.dto.js';
import { JournalService } from '../comptes/journal.service.js';
import type { Connecte } from '../comptes/sessions.service.js';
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
}
