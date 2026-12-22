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
  Req,
} from '@nestjs/common';
import { adressePourAutrui } from '../reseau/adresses.js';
import { Droit, Moi, type Requete } from './acces.guard.js';
import { ChangerRoleDto, InviterDto } from './comptes.dto.js';
import { ComptesService } from './comptes.service.js';
import type { Connecte } from './sessions.service.js';

// Le jeton est placé après un « # » : le navigateur ne l'envoie pas, il n'apparaît dans aucun journal.
const lien = (req: Requete, jeton: string) => ({
  lien: `${adressePourAutrui(req)}/bienvenue#${jeton}`,
});

@Droit('administrer')
@Controller('api/equipe')
export class EquipeController {
  constructor(private readonly comptes: ComptesService) {}

  @Get()
  lister(@Moi() moi: Connecte) {
    return this.comptes.equipe(moi.entrepriseId);
  }

  @Post()
  async inviter(@Moi() moi: Connecte, @Body() saisie: InviterDto, @Req() req: Requete) {
    return lien(req, await this.comptes.inviter(moi, saisie));
  }

  @Post(':id/lien')
  async renouvelerLien(
    @Moi() moi: Connecte,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Requete,
  ) {
    return lien(req, await this.comptes.renouvelerLien(moi, id));
  }

  @Patch(':id')
  @HttpCode(204)
  async changerRole(
    @Moi() moi: Connecte,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { role }: ChangerRoleDto,
  ) {
    await this.comptes.changerRole(moi, id, role);
  }

  @Delete(':id')
  @HttpCode(204)
  async retirer(@Moi() moi: Connecte, @Param('id', ParseUUIDPipe) id: string) {
    await this.comptes.retirer(moi, id);
  }
}
