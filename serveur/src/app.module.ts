import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AffichagesController } from './affichages/affichages.controller.js';
import { AffichagesService } from './affichages/affichages.service.js';
import { BaseService } from './base/base.service.js';
import { AccesGuard } from './comptes/acces.guard.js';
import { CompteController } from './comptes/compte.controller.js';
import { ComptesService } from './comptes/comptes.service.js';
import { ConnexionController } from './comptes/connexion.controller.js';
import { EquipeController } from './comptes/equipe.controller.js';
import { FreinsService } from './comptes/freins.service.js';
import { JournalService } from './comptes/journal.service.js';
import { SessionsService } from './comptes/sessions.service.js';
import { ContenuController } from './contenu/contenu.controller.js';
import { ContenuService } from './contenu/contenu.service.js';
import { ImagesController } from './contenu/images.controller.js';
import { ImagesService } from './contenu/images.service.js';
import { DirectController } from './direct/direct.controller.js';
import { DirectService } from './direct/direct.service.js';
import { EntrepriseController } from './entreprise/entreprise.controller.js';
import { EntrepriseService } from './entreprise/entreprise.service.js';

// Le module déclare ce qui compose le serveur :
// les contrôleurs reçoivent les requêtes, les services font le travail.
@Module({
  controllers: [
    ConnexionController,
    CompteController,
    EquipeController,
    EntrepriseController,
    AffichagesController,
    ContenuController,
    ImagesController,
    DirectController,
  ],
  providers: [
    BaseService,
    SessionsService,
    ComptesService,
    FreinsService,
    JournalService,
    EntrepriseService,
    AffichagesService,
    ContenuService,
    ImagesService,
    DirectService,
    { provide: APP_GUARD, useClass: AccesGuard }, // passe avant toutes les routes
  ],
})
export class AppModule {}
