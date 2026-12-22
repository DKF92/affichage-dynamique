import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { desc } from 'drizzle-orm';
import { BaseService } from '../base/base.service.js';
import { contenus } from '../base/schema.js';
import { DirectService } from '../direct/direct.service.js';
import { ImagesService } from './images.service.js';
import type { ValiderContenuDto } from './valider-contenu.dto.js';
import type { Zone } from './zones.dto.js';

export interface Contenu {
  version: number;
  couleur: string;
  zones: Zone[];
}

const CONTENU_INITIAL: Contenu = {
  version: 0,
  couleur: '#14532d',
  zones: [
    {
      id: 'bienvenue',
      type: 'texte',
      places: {
        portrait: { x: 8, y: 35, l: 84, h: 30, rotation: 0 },
        paysage: { x: 10, y: 25, l: 80, h: 50, rotation: 0 },
      },
      opacite: 100,
      arrondi: 0,
      texte: 'Bienvenue',
      couleur: '#ffffff',
      fond: null,
      police: 'montserrat',
      gras: true,
      italique: false,
      alignement: 'centre',
      vertical: 'milieu',
      tailles: null,
    },
  ],
};

const COLONNES = {
  version: contenus.version,
  couleur: contenus.couleur,
  zones: contenus.zones,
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
    const { couleur, zones } = saisie;
    for (const zone of zones) {
      if (zone.type === 'image') this.images.verifier(zone.image);
    }
    const [nouveau] = await this.base.db
      .insert(contenus)
      .values({ couleur, zones })
      .returning(COLONNES);

    // Si deux personnes valident au même instant, la version la plus récente l'emporte partout.
    if (nouveau.version > this.actuel.version) {
      this.actuel = nouveau;
      this.direct.diffuser('contenu', nouveau);
    }
    return nouveau;
  }
}
