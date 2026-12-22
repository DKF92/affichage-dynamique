import { BadRequestException, Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { desc } from 'drizzle-orm';
import { BaseService } from '../base/base.service.js';
import { contenus, type Positions } from '../base/schema.js';
import { DirectService } from '../direct/direct.service.js';
import { ImagesService } from './images.service.js';
import type { ValiderContenuDto } from './valider-contenu.dto.js';

export interface Contenu {
  version: number;
  titre: string;
  message: string;
  couleur: string;
  image: string | null;
  positions: Positions;
}

const CONTENU_INITIAL: Contenu = {
  version: 0,
  titre: 'Bienvenue',
  message: 'Votre premier contenu apparaîtra ici.',
  couleur: '#14532d',
  image: null,
  positions: { portrait: null, paysage: null },
};

const COLONNES = {
  version: contenus.version,
  titre: contenus.titre,
  message: contenus.message,
  couleur: contenus.couleur,
  image: contenus.image,
  positions: contenus.positions,
};

@Injectable()
export class ContenuService implements OnApplicationBootstrap {
  private actuel = CONTENU_INITIAL;

  // NestJS fournit ces services tout seul, comme l'injection de dépendances d'Angular.
  constructor(
    private readonly base: BaseService,
    private readonly images: ImagesService,
    private readonly direct: DirectService,
  ) {}

  async onApplicationBootstrap() {
    const [dernier] = await this.base.db
      .select(COLONNES)
      .from(contenus)
      .orderBy(desc(contenus.version))
      .limit(1);
    if (dernier) this.actuel = dernier;
  }

  lire(): Contenu {
    return this.actuel;
  }

  async valider(saisie: ValiderContenuDto): Promise<Contenu> {
    const { titre, message, couleur } = saisie;
    if (!titre && !message && !saisie.image) {
      throw new BadRequestException('Écrivez un texte ou choisissez une image.');
    }
    const image = saisie.image ? await this.images.enregistrer(saisie.image) : null;
    const positions = {
      portrait: saisie.positions?.portrait ?? null,
      paysage: saisie.positions?.paysage ?? null,
    };
    const [nouveau] = await this.base.db
      .insert(contenus)
      .values({ titre, message, couleur, image, positions })
      .returning(COLONNES);

    // Si deux personnes valident au même instant, la version la plus récente l'emporte partout.
    if (nouveau.version > this.actuel.version) {
      this.actuel = nouveau;
      this.direct.diffuser('contenu', nouveau);
    }
    return nouveau;
  }
}
