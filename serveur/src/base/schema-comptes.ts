import { sql } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

// Du moins au plus de droits. Ce que chaque rôle permet est décrit dans comptes/droits.ts.
export type Role = 'lecteur' | 'editeur' | 'administrateur';

const date = (nom: string) => timestamp(nom, { withTimezone: true });

// Chaque client de l'application. Toutes les autres données portent son identifiant.
export const entreprises = pgTable('entreprises', {
  id: uuid().primaryKey().defaultRandom(),
  nom: text().notNull(),
  // Relie un écran à l'entreprise. Assez courte pour être tapée avec une télécommande.
  cleEcran: text('cle_ecran')
    .notNull()
    .unique()
    .default(sql`substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)`),
  // Vrai seulement pour les écrans installés avant les comptes, qui n'ont pas de clé.
  ecransSansCle: boolean('ecrans_sans_cle').notNull().default(false),
  creeLe: date('cree_le').notNull().defaultNow(),
});

export const utilisateurs = pgTable(
  'utilisateurs',
  {
    id: uuid().primaryKey().defaultRandom(),
    entrepriseId: uuid('entreprise_id')
      .notNull()
      .references(() => entreprises.id, { onDelete: 'cascade' }),
    nom: text().notNull(),
    email: text().notNull(), // toujours en minuscules
    role: text().$type<Role>().notNull(),
    motDePasse: text('mot_de_passe'), // empreinte ; null tant que l'invitation n'est pas acceptée
    creeLe: date('cree_le').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('utilisateurs_equipe').on(t.entrepriseId, t.email),
    // Une adresse n'ouvre qu'un compte. Une simple invitation ne la réserve pas.
    uniqueIndex('utilisateurs_connexion')
      .on(t.email)
      .where(sql`${t.motDePasse} is not null`),
  ],
);

// La base ne garde que l'empreinte des jetons : la lire ne permet pas de se connecter.
export const sessions = pgTable(
  'sessions',
  {
    empreinte: text().primaryKey(),
    utilisateurId: uuid('utilisateur_id')
      .notNull()
      .references(() => utilisateurs.id, { onDelete: 'cascade' }),
    expireLe: date('expire_le').notNull(),
  },
  (t) => [index('sessions_utilisateur').on(t.utilisateurId)],
);

// Lien à usage unique pour choisir un mot de passe : invitation ou mot de passe oublié.
export const liens = pgTable('liens', {
  empreinte: text().primaryKey(),
  utilisateurId: uuid('utilisateur_id')
    .notNull()
    .unique()
    .references(() => utilisateurs.id, { onDelete: 'cascade' }),
  expireLe: date('expire_le').notNull(),
});

// Qui a fait quoi, visible par les administrateurs de l'entreprise.
export const journal = pgTable(
  'journal',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    entrepriseId: uuid('entreprise_id')
      .notNull()
      .references(() => entreprises.id, { onDelete: 'cascade' }),
    quand: date('quand').notNull().defaultNow(),
    qui: text().notNull(),
    action: text().notNull(),
  },
  (t) => [index('journal_entreprise').on(t.entrepriseId, t.id)],
);
