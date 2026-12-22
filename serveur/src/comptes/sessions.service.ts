import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { and, eq, gt, lt, ne } from 'drizzle-orm';
import type { CookieOptions, Request, Response } from 'express';
import { BaseService } from '../base/base.service.js';
import { entreprises, liens, type Role, sessions, utilisateurs } from '../base/schema-comptes.js';
import { DirectService } from '../direct/direct.service.js';
import { adressePublique } from '../reglages.js';
import { JournalService } from './journal.service.js';
import { empreinteJeton, nouveauJeton } from './secrets.js';

// La personne connectée, disponible dans un contrôleur avec @Moi().
export interface Connecte {
  id: string;
  nom: string;
  email: string;
  role: Role;
  entrepriseId: string;
  entreprise: string;
  session: string;
}

const DUREE = 30 * 24 * 3600_000;

// En https, le préfixe __Host- interdit à un autre site du même domaine de remplacer le cookie.
const nomCookie = () => (adressePublique() ? '__Host-session' : 'affichage-session');
const optionsCookie = (): CookieOptions => ({
  httpOnly: true, // illisible par le JavaScript de la page
  sameSite: 'lax', // pas envoyé quand un autre site appelle le serveur
  secure: adressePublique() !== null,
  path: '/',
});

@Injectable()
export class SessionsService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly erreurs = new Logger('Sessions');
  private menage?: NodeJS.Timeout;

  constructor(
    private readonly base: BaseService,
    private readonly direct: DirectService,
    private readonly journal: JournalService,
  ) {}

  async onApplicationBootstrap() {
    await this.purger();
    this.menage = setInterval(
      () => this.purger().catch((e) => this.erreurs.error(e.message)),
      3600_000,
    );
  }

  async lire(req: Request): Promise<Connecte | null> {
    const prefixe = `${nomCookie()}=`;
    const jeton = req.headers.cookie
      ?.split(/; */)
      .find((c) => c.startsWith(prefixe))
      ?.slice(prefixe.length);
    if (!jeton) return null;
    const [trouve] = await this.base.db
      .select({
        id: utilisateurs.id,
        nom: utilisateurs.nom,
        email: utilisateurs.email,
        role: utilisateurs.role,
        entrepriseId: entreprises.id,
        entreprise: entreprises.nom,
        session: sessions.empreinte,
      })
      .from(sessions)
      .innerJoin(utilisateurs, eq(utilisateurs.id, sessions.utilisateurId))
      .innerJoin(entreprises, eq(entreprises.id, utilisateurs.entrepriseId))
      .where(and(eq(sessions.empreinte, empreinteJeton(jeton)), gt(sessions.expireLe, new Date())));
    return trouve ?? null;
  }

  async ouvrir(res: Response, utilisateurId: string) {
    const jeton = nouveauJeton();
    await this.base.db.insert(sessions).values({
      empreinte: empreinteJeton(jeton),
      utilisateurId,
      expireLe: new Date(Date.now() + DUREE),
    });
    res.cookie(nomCookie(), jeton, { ...optionsCookie(), maxAge: DUREE });
  }

  async fermer(res: Response, session: string) {
    await this.base.db.delete(sessions).where(eq(sessions.empreinte, session));
    this.direct.couper((poste) => poste.session === session);
    res.clearCookie(nomCookie(), optionsCookie());
  }

  async fermerToutes(utilisateurId: string, saufSession = '') {
    await this.base.db
      .delete(sessions)
      .where(and(eq(sessions.utilisateurId, utilisateurId), ne(sessions.empreinte, saufSession)));
    this.direct.couper(
      (poste) => poste.utilisateurId === utilisateurId && poste.session !== saufSession,
    );
  }

  // Coupe la liaison en direct : elle se rétablit avec les droits actuels, ou plus du tout.
  relire(utilisateurId: string) {
    this.direct.couper((poste) => poste.utilisateurId === utilisateurId);
  }

  private async purger() {
    const maintenant = new Date();
    const expirees = await this.base.db
      .delete(sessions)
      .where(lt(sessions.expireLe, maintenant))
      .returning({ empreinte: sessions.empreinte });
    const fermees = new Set(expirees.map((s) => s.empreinte));
    this.direct.couper((poste) => poste.session !== undefined && fermees.has(poste.session));
    await this.base.db.delete(liens).where(lt(liens.expireLe, maintenant));
    await this.journal.purger();
  }

  onApplicationShutdown() {
    clearInterval(this.menage);
  }
}
