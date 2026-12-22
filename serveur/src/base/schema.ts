import { sql } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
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
