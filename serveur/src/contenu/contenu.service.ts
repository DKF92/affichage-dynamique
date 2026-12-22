import { Injectable } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import { BaseService } from '../base/base.service.js';
import { contenus } from '../base/schema.js';
import type { Connecte } from '../comptes/sessions.service.js';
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
export class ContenuService {
  // Contenu montré en ce moment, par entreprise.
  private readonly actuels = new Map<string, Contenu>();

  // NestJS fournit ces services tout seul, comme l'injection de dépendances d'Angular.
  constructor(
    private readonly base: BaseService,
    private readonly images: ImagesService,
    private readonly direct: DirectService,
  ) {}

  async charger(entrepriseId: string) {
    if (this.actuels.has(entrepriseId)) return;
    const [dernier] = await this.base.db
      .select(COLONNES)
      .from(contenus)
      .where(eq(contenus.entrepriseId, entrepriseId))
      .orderBy(desc(contenus.version))
      .limit(1);
    if (dernier) this.retenir(entrepriseId, dernier);
  }

  lire(entrepriseId: string): Contenu {
    return this.actuels.get(entrepriseId) ?? CONTENU_INITIAL;
  }

  // Si deux personnes valident au même instant, la version la plus récente l'emporte partout.
  private retenir(entrepriseId: string, contenu: Contenu): boolean {
    if (contenu.version <= this.lire(entrepriseId).version) return false;
    this.actuels.set(entrepriseId, contenu);
    return true;
  }

  async valider(moi: Connecte, saisie: ValiderContenuDto): Promise<Contenu> {
    const { entrepriseId } = moi;
    const { couleur, zones } = saisie;
    for (const zone of zones) {
      if (zone.type === 'image') this.images.verifier(entrepriseId, zone.image);
    }
    const [nouveau] = await this.base.db
      .insert(contenus)
      .values({ entrepriseId, auteurId: moi.id, couleur, zones })
      .returning(COLONNES);

    if (this.retenir(entrepriseId, nouveau)) {
      this.direct.diffuser(entrepriseId, 'contenu', nouveau);
    }
    return nouveau;
  }
}
