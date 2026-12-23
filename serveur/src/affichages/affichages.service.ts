import { Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { BaseService } from '../base/base.service.js';
import { affichages, contenus } from '../base/schema.js';
import { JournalService } from '../comptes/journal.service.js';
import type { Connecte } from '../comptes/sessions.service.js';
import { type Contenu, CONTENU_INITIAL } from '../contenu/contenu.js';
import { DirectService } from '../direct/direct.service.js';
import type { CreerAffichageDto } from './affichages.dto.js';

export interface Affichage {
  id: string;
  nom: string;
  contenu: Contenu; // montré en ce moment par ses écrans
}
type Liste = Map<string, Affichage>;

const INTROUVABLE = "Cet affichage n'existe plus.";

@Injectable()
export class AffichagesService {
  // Affichages de chaque entreprise, dans l'ordre de création. Lus une fois dans la base, puis
  // tenus à jour ici. Toujours attendre charger() avant d'écrire dans la base.
  private readonly listes = new Map<string, Promise<Liste>>();
  private readonly chargees = new Map<string, Liste>();

  constructor(
    private readonly base: BaseService,
    private readonly direct: DirectService,
    private readonly journal: JournalService,
  ) {}

  charger(entrepriseId: string): Promise<Liste> {
    let liste = this.listes.get(entrepriseId);
    if (!liste) {
      liste = this.lireBase(entrepriseId);
      this.listes.set(entrepriseId, liste);
      liste.catch(() => this.listes.delete(entrepriseId)); // réessayer à la prochaine demande
    }
    return liste;
  }

  private async lireBase(entrepriseId: string): Promise<Liste> {
    const { db } = this.base;
    const lignes = await db
      .select({ id: affichages.id, nom: affichages.nom })
      .from(affichages)
      .where(eq(affichages.entrepriseId, entrepriseId))
      .orderBy(asc(affichages.creeLe), asc(affichages.id));
    const derniers = await db
      .selectDistinctOn([contenus.affichageId], {
        affichageId: contenus.affichageId,
        version: contenus.version,
        couleur: contenus.couleur,
        zones: contenus.zones,
      })
      .from(contenus)
      .innerJoin(affichages, eq(affichages.id, contenus.affichageId))
      .where(eq(affichages.entrepriseId, entrepriseId))
      .orderBy(contenus.affichageId, desc(contenus.version));
    const parAffichage = new Map(derniers.map(({ affichageId, ...c }) => [affichageId, c]));
    const liste: Liste = new Map(
      lignes.map((l) => [l.id, { ...l, contenu: parAffichage.get(l.id) ?? CONTENU_INITIAL }]),
    );
    this.chargees.set(entrepriseId, liste);
    return liste;
  }

  // Immédiat, contrairement à charger(), qui doit avoir été attendu avant.
  lister(entrepriseId: string): Affichage[] {
    return [...(this.chargees.get(entrepriseId)?.values() ?? [])];
  }
  lire(entrepriseId: string, id: string): Affichage | undefined {
    return this.chargees.get(entrepriseId)?.get(id);
  }

  // Un affichage d'une autre entreprise est introuvable, comme s'il n'existait pas.
  async exiger(entrepriseId: string, id: string): Promise<Affichage> {
    const affichage = (await this.charger(entrepriseId)).get(id);
    if (!affichage) throw new NotFoundException(INTROUVABLE);
    return affichage;
  }

  private annoncer(entrepriseId: string) {
    this.direct.diffuser(
      (poste) => poste.role === 'gestion' && poste.entrepriseId === entrepriseId,
      'affichages',
      this.lister(entrepriseId),
    );
  }

  async creer(moi: Connecte, { nom, copieDe }: CreerAffichageDto): Promise<Affichage> {
    const { entrepriseId } = moi;
    const liste = await this.charger(entrepriseId);
    const modele = copieDe ? (await this.exiger(entrepriseId, copieDe)).contenu : null;
    const affichage = await this.base.db.transaction(async (tx) => {
      const [{ id }] = await tx
        .insert(affichages)
        .values({ entrepriseId, nom })
        .returning({ id: affichages.id });
      if (!modele?.version) return { id, nom, contenu: CONTENU_INITIAL };
      const { couleur, zones } = modele;
      const [{ version }] = await tx
        .insert(contenus)
        .values({ entrepriseId, affichageId: id, auteurId: moi.id, couleur, zones })
        .returning({ version: contenus.version });
      return { id, nom, contenu: { version, couleur, zones } };
    });
    liste.set(affichage.id, affichage);
    this.annoncer(entrepriseId);
    await this.journal.noter(moi, `a créé l'affichage « ${nom} »`);
    return affichage;
  }

  async renommer(moi: Connecte, id: string, nom: string) {
    const affichage = await this.exiger(moi.entrepriseId, id);
    const ancien = affichage.nom;
    await this.base.db.update(affichages).set({ nom }).where(this.celui(moi, id));
    affichage.nom = nom;
    this.annoncer(moi.entrepriseId);
    await this.journal.noter(moi, `a renommé l'affichage « ${ancien} » en « ${nom} »`);
  }

  async supprimer(moi: Connecte, id: string) {
    const { nom } = await this.exiger(moi.entrepriseId, id);
    await this.base.db.delete(affichages).where(this.celui(moi, id));
    (await this.charger(moi.entrepriseId)).delete(id);
    this.direct.couper((poste) => poste.affichageId === id);
    this.annoncer(moi.entrepriseId);
    await this.journal.noter(moi, `a supprimé l'affichage « ${nom} »`);
  }

  // Si deux personnes valident au même instant, la version la plus récente l'emporte partout.
  montrer(entrepriseId: string, id: string, contenu: Contenu) {
    const affichage = this.lire(entrepriseId, id);
    if (!affichage || contenu.version <= affichage.contenu.version) return;
    affichage.contenu = contenu;
    this.direct.diffuser((poste) => poste.affichageId === id, 'contenu', contenu);
    this.direct.diffuser(
      (poste) => poste.role === 'gestion' && poste.entrepriseId === entrepriseId,
      'contenu',
      { affichage: id, contenu },
    );
  }

  // Les liens

  async acces(moi: Connecte, id: string) {
    const [acces] = await this.base.db
      .select({ cle: affichages.cle, sansCle: affichages.sansCle })
      .from(affichages)
      .where(this.celui(moi, id));
    if (!acces) throw new NotFoundException(INTROUVABLE);
    return acces;
  }

  // Que montre ce lien ? Les écrans installés ont leur propre clé : voir ecrans.service.ts.
  async trouver(cle: string | undefined) {
    if (cle !== undefined && !/^[0-9a-f]{12}$/.test(cle)) return null;
    const [trouve] = await this.base.db
      .select({ affichageId: affichages.id, entrepriseId: affichages.entrepriseId })
      .from(affichages)
      .where(cle ? eq(affichages.cle, cle) : eq(affichages.sansCle, true))
      .limit(1);
    return trouve ?? null;
  }

  // Les écrans ouverts avec ce lien s'arrêtent. Ceux installés avec leur propre clé continuent.
  async changerCle(moi: Connecte, id: string) {
    const { nom } = await this.exiger(moi.entrepriseId, id);
    await this.base.db
      .update(affichages)
      .set({ cle: sql`default`, sansCle: false })
      .where(this.celui(moi, id));
    this.direct.couper((poste) => poste.affichageId === id && !poste.ecranId);
    await this.journal.noter(moi, `a changé le lien de l'affichage « ${nom} »`);
  }

  private celui(moi: Connecte, id: string) {
    return and(eq(affichages.id, id), eq(affichages.entrepriseId, moi.entrepriseId));
  }
}
