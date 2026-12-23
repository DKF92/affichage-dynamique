import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import type { Zone } from '../contenu/zones.dto.js';
import { entreprises, utilisateurs } from './schema-comptes.js';

const date = (nom: string) => timestamp(nom, { withTimezone: true });

// Une entreprise a autant d'affichages qu'elle veut, chacun avec son propre contenu et son lien.
export const affichages = pgTable(
  'affichages',
  {
    id: uuid().primaryKey().defaultRandom(),
    entrepriseId: uuid('entreprise_id')
      .notNull()
      .references(() => entreprises.id, { onDelete: 'cascade' }),
    nom: text().notNull(),
    // La fin du lien à ouvrir sur un écran. Assez courte pour être tapée avec une télécommande.
    cle: text()
      .notNull()
      .unique()
      .default(sql`substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)`),
    // Vrai seulement pour les écrans installés avant les comptes, qui n'ont pas de clé.
    sansCle: boolean('sans_cle').notNull().default(false),
    creeLe: date('cree_le').notNull().defaultNow(),
  },
  (t) => [index('affichages_entreprise').on(t.entrepriseId)],
);

// Les écrans installés avec leur propre clé (QR code et code court). Chacun peut être coupé seul.
export const ecrans = pgTable(
  'ecrans',
  {
    id: uuid().primaryKey().defaultRandom(),
    entrepriseId: uuid('entreprise_id')
      .notNull()
      .references(() => entreprises.id, { onDelete: 'cascade' }),
    nom: text().notNull(),
    // null : son affichage a été supprimé, il attend qu'on lui en choisisse un autre.
    affichageId: uuid('affichage_id').references(() => affichages.id, { onDelete: 'set null' }),
    empreinte: text().notNull().unique(), // de sa clé, que seul l'appareil connaît
    vuLe: date('vu_le').notNull().defaultNow(), // dernière connexion ou déconnexion
    creeLe: date('cree_le').notNull().defaultNow(),
  },
  (t) => [index('ecrans_entreprise').on(t.entrepriseId)],
);

// Chaque clic sur « Valider » ajoute une ligne. Les écrans montrent la dernière de leur affichage.
export const contenus = pgTable(
  'contenus',
  {
    entrepriseId: uuid('entreprise_id')
      .notNull()
      .references(() => entreprises.id, { onDelete: 'cascade' }),
    affichageId: uuid('affichage_id')
      .notNull()
      .references(() => affichages.id, { onDelete: 'cascade' }),
    auteurId: uuid('auteur_id').references(() => utilisateurs.id, { onDelete: 'set null' }),
    version: integer().primaryKey().generatedAlwaysAsIdentity(),
    couleur: text().notNull(),
    zones: jsonb().$type<Zone[]>().notNull(), // de l'arrière vers l'avant
    valideLe: date('valide_le').notNull().defaultNow(),
  },
  (t) => [index('contenus_affichage').on(t.affichageId, t.version)],
);

export type EtatMedia = 'attente' | 'conversion' | 'pret' | 'echec';

// La médiathèque : les images et les vidéos de l'entreprise, après conversion.
export const medias = pgTable(
  'medias',
  {
    id: uuid().primaryKey().defaultRandom(),
    entrepriseId: uuid('entreprise_id')
      .notNull()
      .references(() => entreprises.id, { onDelete: 'cascade' }),
    auteurId: uuid('auteur_id').references(() => utilisateurs.id, { onDelete: 'set null' }),
    nom: text().notNull(), // celui du fichier d'origine
    etat: text().$type<EtatMedia>().notNull().default('attente'),
    probleme: text(), // pourquoi la conversion a échoué
    // Connus une fois le fichier prêt. Les adresses commencent par /medias/ (ou /images/, avant la
    // médiathèque) et donnent aussi la place du fichier dans le dossier de données.
    type: text().$type<'image' | 'video'>(),
    adresse: text(),
    apercu: text(),
    largeur: integer(),
    hauteur: integer(),
    duree: real(), // en secondes, pour une vidéo
    poids: bigint({ mode: 'number' }).notNull(), // en octets
    creeLe: date('cree_le').notNull().defaultNow(),
  },
  (t) => [index('medias_entreprise').on(t.entrepriseId, t.creeLe)],
);
