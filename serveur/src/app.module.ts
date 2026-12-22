import { Module } from '@nestjs/common';
import { BaseService } from './base/base.service.js';
import { ContenuController } from './contenu/contenu.controller.js';
import { ContenuService } from './contenu/contenu.service.js';
import { ImagesController } from './contenu/images.controller.js';
import { ImagesService } from './contenu/images.service.js';
import { DirectController } from './direct/direct.controller.js';
import { DirectService } from './direct/direct.service.js';
import { ReseauController } from './reseau/reseau.controller.js';

// Le module déclare ce qui compose le serveur :
// les contrôleurs reçoivent les requêtes, les services font le travail.
@Module({
  controllers: [ContenuController, ImagesController, DirectController, ReseauController],
  providers: [BaseService, ContenuService, ImagesService, DirectService],
})
export class AppModule {}
