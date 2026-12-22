import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { DirectService } from '../direct/direct.service.js';
import { ContenuService } from './contenu.service.js';
import { ValiderContenuDto } from './valider-contenu.dto.js';

@Controller('api/contenu')
export class ContenuController {
  constructor(
    private readonly contenu: ContenuService,
    private readonly direct: DirectService,
  ) {}

  // Appelé par le bouton « Valider ».
  @Post()
  @HttpCode(200)
  async valider(@Body() saisie: ValiderContenuDto) {
    return { contenu: await this.contenu.valider(saisie), ...this.direct.compter() };
  }
}
