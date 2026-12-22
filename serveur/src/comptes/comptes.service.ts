import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { and, asc, eq, gt, inArray, isNotNull } from 'drizzle-orm';
import { BaseService } from '../base/base.service.js';
import { affichages } from '../base/schema.js';
import { entreprises, liens, type Role, utilisateurs } from '../base/schema-comptes.js';
import type {
  ChangerMotDePasseDto,
  ChoisirMotDePasseDto,
  ConnexionDto,
  InscriptionDto,
  InviterDto,
  ModifierCompteDto,
} from './comptes.dto.js';
import { NOMS_ROLES } from './droits.js';
import { JournalService } from './journal.service.js';
import { empreinteJeton, hacher, nouveauJeton, verifier } from './secrets.js';
import { type Connecte, SessionsService } from './sessions.service.js';

const JOUR = 24 * 3600_000;
const LIEN_INVALIDE =
  "Ce lien a expiré ou a déjà servi. Demandez-en un nouveau à l'administrateur.";

// La base refuse elle-même les doublons, même si deux demandes arrivent au même instant.
async function sansDoublon<T>(operation: Promise<T>, message: string): Promise<T> {
  try {
    return await operation;
  } catch (e) {
    const { code, cause } = e as { code?: string; cause?: { code?: string } };
    if (['23505', '40001'].includes(cause?.code ?? code ?? ''))
      throw new ConflictException(message);
    throw e;
  }
}
const EMAIL_PRIS = 'Cette adresse e-mail a déjà un compte.';

@Injectable()
export class ComptesService {
  constructor(
    private readonly base: BaseService,
    private readonly sessions: SessionsService,
    private readonly journal: JournalService,
  ) {}

  async aucunCompte() {
    return (
      (await this.base.db.select({ id: utilisateurs.id }).from(utilisateurs).limit(1)).length === 0
    );
  }

  // Crée une entreprise et son premier administrateur. Retourne l'identifiant de la personne.
  async inscrire(saisie: InscriptionDto, premierSeulement: boolean): Promise<string> {
    const { entreprise: nom, email } = saisie;
    const motDePasse = await hacher(saisie.motDePasse);
    return sansDoublon(
      this.base.db.transaction(
        async (tx) => {
          const [compte] = await tx.select({ id: utilisateurs.id }).from(utilisateurs).limit(1);
          if (compte && premierSeulement)
            throw new ForbiddenException('Les inscriptions sont fermées.');
          // Le premier compte reprend l'entreprise créée pour les contenus d'avant les comptes.
          const [reprise] = compte
            ? []
            : await tx
                .update(entreprises)
                .set({ nom })
                .where(
                  inArray(
                    entreprises.id,
                    tx
                      .select({ id: affichages.entrepriseId })
                      .from(affichages)
                      .where(eq(affichages.sansCle, true)),
                  ),
                )
                .returning({ id: entreprises.id });
          const { id: entrepriseId } =
            reprise ??
            (await tx.insert(entreprises).values({ nom }).returning({ id: entreprises.id }))[0];
          if (!reprise)
            await tx.insert(affichages).values({ entrepriseId, nom: 'Affichage principal' });
          const [cree] = await tx
            .insert(utilisateurs)
            .values({ entrepriseId, nom: saisie.nom, email, role: 'administrateur', motDePasse })
            .returning({ id: utilisateurs.id });
          return cree.id;
        },
        { isolationLevel: 'serializable' },
      ),
      EMAIL_PRIS,
    );
  }

  async connecter({ email, motDePasse }: ConnexionDto): Promise<string> {
    const [compte] = await this.base.db
      .select({ id: utilisateurs.id, motDePasse: utilisateurs.motDePasse })
      .from(utilisateurs)
      .where(and(eq(utilisateurs.email, email), isNotNull(utilisateurs.motDePasse)));
    if (!(await verifier(motDePasse, compte?.motDePasse))) {
      // Même message dans les deux cas, pour ne pas révéler quelles adresses ont un compte.
      throw new UnauthorizedException('Adresse e-mail ou mot de passe incorrect.');
    }
    return compte.id;
  }

  // Invitation et mot de passe oublié

  async creerLien(utilisateurId: string, duree: number): Promise<string> {
    const jeton = nouveauJeton();
    const lien = { empreinte: empreinteJeton(jeton), expireLe: new Date(Date.now() + duree) };
    await this.base.db
      .insert(liens)
      .values({ utilisateurId, ...lien })
      .onConflictDoUpdate({ target: liens.utilisateurId, set: lien }); // l'ancien lien ne sert plus
    return jeton;
  }

  async lireLien(jeton: string) {
    const [trouve] = await this.base.db
      .select({
        id: utilisateurs.id,
        nom: utilisateurs.nom,
        email: utilisateurs.email,
        entreprise: entreprises.nom,
        motDePasse: utilisateurs.motDePasse,
      })
      .from(liens)
      .innerJoin(utilisateurs, eq(utilisateurs.id, liens.utilisateurId))
      .innerJoin(entreprises, eq(entreprises.id, utilisateurs.entrepriseId))
      .where(and(eq(liens.empreinte, empreinteJeton(jeton)), gt(liens.expireLe, new Date())));
    if (!trouve) throw new GoneException(LIEN_INVALIDE);
    const { motDePasse, ...reste } = trouve;
    return { ...reste, invitation: motDePasse === null };
  }

  async utiliserLien(saisie: ChoisirMotDePasseDto): Promise<string> {
    const { id } = await this.lireLien(saisie.jeton);
    const motDePasse = await hacher(saisie.motDePasse);
    await sansDoublon(
      this.base.db.transaction(async (tx) => {
        const utilises = await tx
          .delete(liens)
          .where(eq(liens.empreinte, empreinteJeton(saisie.jeton)))
          .returning();
        if (!utilises.length) throw new GoneException(LIEN_INVALIDE);
        await tx.update(utilisateurs).set({ motDePasse }).where(eq(utilisateurs.id, id));
      }),
      `${EMAIL_PRIS} Demandez une invitation avec une autre adresse.`,
    );
    await this.sessions.fermerToutes(id);
    return id;
  }

  // Mon compte

  private async exigerMotDePasse(moi: Connecte, motDePasse: string | undefined) {
    const [compte] = await this.base.db
      .select({ motDePasse: utilisateurs.motDePasse })
      .from(utilisateurs)
      .where(eq(utilisateurs.id, moi.id));
    if (!motDePasse || !(await verifier(motDePasse, compte?.motDePasse))) {
      throw new BadRequestException('Mot de passe actuel incorrect.');
    }
  }

  async modifierCompte(moi: Connecte, { nom, email, motDePasse }: ModifierCompteDto) {
    if (email !== moi.email) await this.exigerMotDePasse(moi, motDePasse);
    await sansDoublon(
      this.base.db
        .update(utilisateurs)
        .set({ nom, email })
        .where(eq(utilisateurs.id, moi.id))
        .execute(),
      EMAIL_PRIS,
    );
  }

  async changerMotDePasse(moi: Connecte, { actuel, nouveau }: ChangerMotDePasseDto) {
    await this.exigerMotDePasse(moi, actuel);
    await this.base.db
      .update(utilisateurs)
      .set({ motDePasse: await hacher(nouveau) })
      .where(eq(utilisateurs.id, moi.id));
    await this.sessions.fermerToutes(moi.id, moi.session);
  }

  // Équipe. Chaque requête filtre sur l'entreprise de la personne connectée.

  async equipe(entrepriseId: string) {
    const membres = await this.base.db
      .select({
        id: utilisateurs.id,
        nom: utilisateurs.nom,
        email: utilisateurs.email,
        role: utilisateurs.role,
        motDePasse: utilisateurs.motDePasse,
      })
      .from(utilisateurs)
      .where(eq(utilisateurs.entrepriseId, entrepriseId))
      .orderBy(asc(utilisateurs.creeLe));
    return membres.map(({ motDePasse, ...m }) => ({ ...m, enAttente: motDePasse === null }));
  }

  async inviter(moi: Connecte, saisie: InviterDto): Promise<string> {
    const [cree] = await sansDoublon(
      this.base.db
        .insert(utilisateurs)
        .values({ ...saisie, entrepriseId: moi.entrepriseId })
        .returning({ id: utilisateurs.id })
        .execute(),
      'Cette personne fait déjà partie de votre équipe.',
    );
    await this.journal.noter(moi, `a invité ${saisie.nom} (${NOMS_ROLES[saisie.role]})`);
    return this.creerLien(cree.id, 7 * JOUR);
  }

  async renouvelerLien(moi: Connecte, id: string): Promise<string> {
    const [membre] = await this.base.db
      .select({ nom: utilisateurs.nom, motDePasse: utilisateurs.motDePasse })
      .from(utilisateurs)
      .where(and(eq(utilisateurs.id, id), eq(utilisateurs.entrepriseId, moi.entrepriseId)));
    if (!membre) throw new NotFoundException('Personne introuvable.');
    const invitation = membre.motDePasse === null;
    await this.journal.noter(
      moi,
      invitation
        ? `a renouvelé l'invitation de ${membre.nom}`
        : `a créé un lien de nouveau mot de passe pour ${membre.nom}`,
    );
    return this.creerLien(id, invitation ? 7 * JOUR : JOUR);
  }

  async changerRole(moi: Connecte, id: string, role: Role) {
    const { nom } = await this.agirSurMembre(moi, id, (tx, membre) =>
      tx.update(utilisateurs).set({ role }).where(membre).returning({ nom: utilisateurs.nom }),
    );
    await this.journal.noter(moi, `a donné le rôle ${NOMS_ROLES[role]} à ${nom}`);
    this.sessions.relire(id);
  }

  async retirer(moi: Connecte, id: string) {
    const { nom } = await this.agirSurMembre(moi, id, (tx, membre) =>
      tx.delete(utilisateurs).where(membre).returning({ nom: utilisateurs.nom }),
    );
    await this.journal.noter(moi, `a retiré ${nom} de l'équipe`);
    this.sessions.relire(id);
  }

  // Il reste toujours un administrateur : personne ne change son propre accès, et le verrou sur
  // l'entreprise empêche deux administrateurs de se retirer l'un l'autre au même instant.
  private agirSurMembre(
    moi: Connecte,
    id: string,
    agir: (
      tx: Pick<BaseService['db'], 'update' | 'delete'>,
      membre: ReturnType<typeof and>,
    ) => Promise<{ nom: string }[]>,
  ) {
    if (id === moi.id) {
      throw new BadRequestException('Demandez à un autre administrateur de changer votre accès.');
    }
    return this.base.db.transaction(async (tx) => {
      await tx
        .select({ id: entreprises.id })
        .from(entreprises)
        .where(eq(entreprises.id, moi.entrepriseId))
        .for('update');
      const [auteur] = await tx
        .select({ role: utilisateurs.role })
        .from(utilisateurs)
        .where(eq(utilisateurs.id, moi.id));
      if (auteur?.role !== 'administrateur') {
        throw new ForbiddenException('Votre rôle ne permet pas cette action.');
      }
      const [membre] = await agir(
        tx,
        and(eq(utilisateurs.id, id), eq(utilisateurs.entrepriseId, moi.entrepriseId)),
      );
      if (!membre) throw new NotFoundException('Personne introuvable.');
      return membre;
    });
  }
}
