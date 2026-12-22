import { Body, Controller, Post } from '@nestjs/common';
import { ImagesService } from './images.service.js';

@Controller('api/images')
export class ImagesController {
  constructor(private readonly images: ImagesService) {}

  // Appelé dès qu'une image est ajoutée dans l'éditeur. Les écrans ne la montrent qu'après « Valider ».
  @Post()
  async ajouter(@Body() octets: unknown) {
    return { image: await this.images.enregistrer(octets) };
  }
}
