import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { Droit, Moi, type Requete } from '../comptes/acces.guard.js';
import type { Connecte } from '../comptes/sessions.service.js';
import { DeposerMediaDto } from './medias.dto.js';
import { MediasService } from './medias.service.js';

// Les changements arrivent ensuite en direct : événements « media » et « media-supprime ».
@Controller('api/medias')
export class MediasController {
  constructor(private readonly medias: MediasService) {}

  @Get()
  @Droit('publier')
  lister(@Moi() moi: Connecte) {
    return this.medias.lister(moi.entrepriseId);
  }

  // Le corps de la demande est le fichier lui-même. Il est écrit sur le disque au fur et à mesure,
  // sans passer en entier par la mémoire. La réponse part avant la conversion.
  @Post()
  @Droit('publier')
  deposer(@Moi() moi: Connecte, @Query() { nom }: DeposerMediaDto, @Req() req: Requete) {
    return this.medias.deposer(moi, nom, req);
  }

  @Delete(':id')
  @Droit('publier')
  @HttpCode(204)
  async supprimer(@Moi() moi: Connecte, @Param('id', ParseUUIDPipe) id: string) {
    await this.medias.supprimer(moi, id);
  }
}
