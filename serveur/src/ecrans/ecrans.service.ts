import { Injectable, Logger, type MessageEvent, NotFoundException } from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';
import { Observable } from 'rxjs';
import { AffichagesService } from '../affichages/affichages.service.js';
import { BaseService } from '../base/base.service.js';
import { ecrans } from '../base/schema.js';
import { FreinsService } from '../comptes/freins.service.js';
import { JournalService } from '../comptes/journal.service.js';
import { empreinteJeton } from '../comptes/secrets.js';
import type { Connecte } from '../comptes/sessions.service.js';
import { DirectService, type Poste } from '../direct/direct.service.js';
import type { ModifierEcranDto, RelierEcranDto } from './ecrans.dto.js';
import { InstallationsService } from './installations.service.js';

const INTROUVABLE = "Cet écran n'existe plus.";

// Les écrans installés : chacun a son nom, son affichage et sa propre clé, qu'on peut couper seule.
// L'écran invente lui-même sa clé et la garde. La base n'en connaît que l'empreinte.
@Injectable()
export class EcransService {
  private readonly erreurs = new Logger('Écrans');
  private annonces: Promise<void> = Promise.resolve();

  constructor(
    private readonly base: BaseService,
    private readonly affichages: AffichagesService,
    private readonly installations: InstallationsService,
    private readonly direct: DirectService,
    private readonly freins: FreinsService,
    private readonly journal: JournalService,
  ) {}

  async lister(entrepriseId: string) {
    const lignes = await this.base.db
      .select({
        id: ecrans.id,
        nom: ecrans.nom,
        affichageId: ecrans.affichageId,
        vuLe: ecrans.vuLe,
      })
      .from(ecrans)
      .where(eq(ecrans.entrepriseId, entrepriseId))
      .orderBy(asc(ecrans.creeLe), asc(ecrans.id));
    const connectes = this.direct.ecransConnectes(entrepriseId);
    return lignes.map((ecran) => ({ ...ecran, connecte: connectes.has(ecran.id) }));
  }

  // L'une après l'autre : une ancienne liste ne doit pas arriver après une nouvelle.
  private annoncer(entrepriseId: string) {
    this.annonces = this.annonces
      .then(async () => {
        const liste = await this.lister(entrepriseId);
        this.direct.diffuser(
          (poste) => poste.role === 'gestion' && poste.entrepriseId === entrepriseId,
          'ecrans',
          liste,
        );
      })
      .catch((e) => this.signaler(e));
    return this.annonces;
  }

  // La liaison en direct

  // Pour une page de gestion qui vient de s'ouvrir : la liste arrive juste après le reste.
  avecListe(entrepriseId: string, suite: Observable<MessageEvent>): Observable<MessageEvent> {
    return new Observable((liaison) => {
      const abonnement = suite.subscribe(liaison);
      this.annoncer(entrepriseId);
      return abonnement;
    });
  }

  // null : aucun écran n'a cette clé, il reste à le relier.
  async ouvrir(cle: string): Promise<Observable<MessageEvent> | null> {
    const [ecran] = await this.base.db
      .select({
        ecranId: ecrans.id,
        entrepriseId: ecrans.entrepriseId,
        affichageId: ecrans.affichageId,
      })
      .from(ecrans)
      .where(eq(ecrans.empreinte, empreinteJeton(cle)));
    if (!ecran) return null;
    const { ecranId, entrepriseId } = ecran;
    await this.affichages.charger(entrepriseId);
    return new Observable((liaison) => {
      const affichageId = ecran.affichageId ?? undefined;
      const poste: Poste = { role: 'ecran', entrepriseId, affichageId, ecranId };
      const abonnement = this.direct
        .ouvrir(poste, () => this.montre(entrepriseId, affichageId))
        .subscribe(liaison);
      this.noterPassage(ecranId, entrepriseId);
      return () => {
        abonnement.unsubscribe();
        this.noterPassage(ecranId, entrepriseId);
      };
    });
  }

  private montre(entrepriseId: string, affichageId: string | null | undefined): MessageEvent {
    const affichage = affichageId && this.affichages.lire(entrepriseId, affichageId);
    return affichage
      ? { type: 'contenu', data: affichage.contenu }
      : { type: 'sans-affichage', data: {} };
  }

  // À la connexion et à la déconnexion. L'écran a pu changer pendant qu'il se connectait : on le relit.
  private async noterPassage(ecranId: string, entrepriseId: string) {
    try {
      const [actuel] = await this.base.db
        .update(ecrans)
        .set({ vuLe: new Date() })
        .where(eq(ecrans.id, ecranId))
        .returning({ affichageId: ecrans.affichageId });
      if (!actuel) this.direct.couper((poste) => poste.ecranId === ecranId);
      else this.placer(ecranId, entrepriseId, actuel.affichageId);
      await this.annoncer(entrepriseId);
    } catch (e) {
      this.signaler(e);
    }
  }

  private placer(ecranId: string, entrepriseId: string, affichageId: string | null) {
    this.direct.placer(ecranId, affichageId ?? undefined, this.montre(entrepriseId, affichageId));
  }

  // À l'arrêt de l'application, les écrans se déconnectent alors que la base est déjà fermée.
  private signaler(e: unknown) {
    this.erreurs.debug(String(e));
  }

  // Depuis la page de gestion

  async relier(moi: Connecte, { code, nom, affichageId }: RelierEcranDto) {
    const { entrepriseId } = moi;
    await this.affichages.exiger(entrepriseId, affichageId);
    const frein = `code écran ${moi.id}`;
    this.freins.compter(frein, 30);
    const empreinte = this.installations.prendre(code);
    if (!empreinte) {
      throw new NotFoundException(
        "Aucun écran n'affiche ce code. Regardez le code visible en ce moment : il change toutes les 10 minutes.",
      );
    }
    this.freins.oublier(frein);
    try {
      await this.base.db.insert(ecrans).values({ entrepriseId, nom, affichageId, empreinte });
    } finally {
      this.installations.terminer(empreinte); // en cas d'échec, l'écran reçoit un nouveau code
    }
    await this.annoncer(entrepriseId);
    await this.journal.noter(moi, `a relié l'écran « ${nom} »`);
  }

  async modifier(moi: Connecte, id: string, { nom, affichageId }: ModifierEcranDto) {
    const { entrepriseId } = moi;
    const avant = await this.exiger(moi, id);
    if (nom && nom !== avant.nom) {
      await this.base.db.update(ecrans).set({ nom }).where(this.celui(moi, id));
      await this.journal.noter(moi, `a renommé l'écran « ${avant.nom} » en « ${nom} »`);
    }
    if (affichageId && affichageId !== avant.affichageId) {
      const affichage = await this.affichages.exiger(entrepriseId, affichageId);
      await this.base.db.update(ecrans).set({ affichageId }).where(this.celui(moi, id));
      this.placer(id, entrepriseId, affichageId);
      const action = `montre « ${affichage.nom} » sur l'écran « ${nom ?? avant.nom} »`;
      await this.journal.noter(moi, action);
    }
    await this.annoncer(entrepriseId);
  }

  // La clé de l'écran ne vaut plus rien : il s'efface et propose de le relier de nouveau.
  async couper(moi: Connecte, id: string) {
    const { nom } = await this.exiger(moi, id);
    await this.base.db.delete(ecrans).where(this.celui(moi, id));
    this.direct.couper((poste) => poste.ecranId === id);
    await this.annoncer(moi.entrepriseId);
    await this.journal.noter(moi, `a coupé l'écran « ${nom} »`);
  }

  private async exiger(moi: Connecte, id: string) {
    const [ecran] = await this.base.db
      .select({ nom: ecrans.nom, affichageId: ecrans.affichageId })
      .from(ecrans)
      .where(this.celui(moi, id));
    if (!ecran) throw new NotFoundException(INTROUVABLE);
    return ecran;
  }

  private celui(moi: Connecte, id: string) {
    return and(eq(ecrans.id, id), eq(ecrans.entrepriseId, moi.entrepriseId));
  }
}
