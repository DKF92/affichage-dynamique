import { Body, Controller, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { Droit, Moi } from '../comptes/acces.guard.js';
import { JournalService } from '../comptes/journal.service.js';
import type { Connecte } from '../comptes/sessions.service.js';
import { DirectService } from '../direct/direct.service.js';
import { ContenuService } from './contenu.service.js';
import { ValiderContenuDto } from './valider-contenu.dto.js';

@Controller('api/affichages/:id/contenu')
export class ContenuController {
  constructor(
    private readonly contenu: ContenuService,
    private readonly direct: DirectService,
    private readonly journal: JournalService,
  ) {}

  // Appelé par le bouton « Valider ».
  @Post()
  @Droit('publier')
  @HttpCode(200)
  async valider(
    @Moi() moi: Connecte,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() saisie: ValiderContenuDto,
  ) {
    const { nom, contenu } = await this.contenu.valider(moi, id, saisie);
    await this.journal.noter(moi, `a changé l'affichage « ${nom} »`);
    return { contenu, ecrans: this.direct.compter(moi.entrepriseId)[id] ?? 0 };
  }
}
