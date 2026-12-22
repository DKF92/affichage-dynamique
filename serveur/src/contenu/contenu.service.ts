import { Injectable } from '@nestjs/common';
import { AffichagesService } from '../affichages/affichages.service.js';
import { BaseService } from '../base/base.service.js';
import { contenus } from '../base/schema.js';
import type { Connecte } from '../comptes/sessions.service.js';
import type { Contenu } from './contenu.js';
import { ImagesService } from './images.service.js';
import type { ValiderContenuDto } from './valider-contenu.dto.js';

@Injectable()
export class ContenuService {
  // NestJS fournit ces services tout seul, comme l'injection de dépendances d'Angular.
  constructor(
    private readonly base: BaseService,
    private readonly images: ImagesService,
    private readonly affichages: AffichagesService,
  ) {}

  async valider(moi: Connecte, affichageId: string, saisie: ValiderContenuDto) {
    const { entrepriseId } = moi;
    const { couleur, zones } = saisie;
    const { nom } = await this.affichages.exiger(entrepriseId, affichageId);
    for (const zone of zones) {
      if (zone.type === 'image') this.images.verifier(entrepriseId, zone.image);
    }
    const [contenu]: Contenu[] = await this.base.db
      .insert(contenus)
      .values({ entrepriseId, affichageId, auteurId: moi.id, couleur, zones })
      .returning({ version: contenus.version, couleur: contenus.couleur, zones: contenus.zones });
    this.affichages.montrer(entrepriseId, affichageId, contenu);
    return { nom, contenu };
  }
}
