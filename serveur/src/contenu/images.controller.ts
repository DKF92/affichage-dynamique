import { Body, Controller, Post } from '@nestjs/common';
import { Droit, Moi } from '../comptes/acces.guard.js';
import type { Connecte } from '../comptes/sessions.service.js';
import { ImagesService } from './images.service.js';

@Controller('api/images')
export class ImagesController {
  constructor(private readonly images: ImagesService) {}

  // Appelé dès qu'une image est ajoutée dans l'éditeur. Les écrans ne la montrent qu'après « Valider ».
  @Post()
  @Droit('publier')
  async ajouter(@Moi() moi: Connecte, @Body() octets: unknown) {
    return { image: await this.images.enregistrer(moi.entrepriseId, octets) };
  }
}
