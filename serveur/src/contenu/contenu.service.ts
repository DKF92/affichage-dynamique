import { BadRequestException, Injectable } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import { BaseService } from '../base/base.service.js';
import { contenus, type Positions } from '../base/schema.js';
import type { Connecte } from '../comptes/sessions.service.js';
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
    const { titre, message, couleur } = saisie;
    if (!titre && !message && !saisie.image) {
      throw new BadRequestException('Écrivez un texte ou choisissez une image.');
    }
    const image = saisie.image ? await this.images.enregistrer(entrepriseId, saisie.image) : null;
    const positions = {
      portrait: saisie.positions?.portrait ?? null,
      paysage: saisie.positions?.paysage ?? null,
    };
    const [nouveau] = await this.base.db
      .insert(contenus)
      .values({ entrepriseId, auteurId: moi.id, titre, message, couleur, image, positions })
      .returning(COLONNES);

    if (this.retenir(entrepriseId, nouveau)) {
      this.direct.diffuser(entrepriseId, 'contenu', nouveau);
    }
    return nouveau;
  }
}
