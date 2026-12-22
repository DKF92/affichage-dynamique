import { index, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { entreprises, utilisateurs } from './schema-comptes.js';

// Centre du texte, en pourcentage de l'écran. null = position proposée par l'application.
export type Position = { x: number; y: number } | null;
export type Positions = { portrait: Position; paysage: Position };

// Chaque clic sur « Valider » ajoute une ligne. Les écrans montrent la dernière de leur entreprise.
export const contenus = pgTable(
  'contenus',
  {
    entrepriseId: uuid('entreprise_id')
      .notNull()
      .references(() => entreprises.id, { onDelete: 'cascade' }),
    auteurId: uuid('auteur_id').references(() => utilisateurs.id, { onDelete: 'set null' }),
    version: integer().primaryKey().generatedAlwaysAsIdentity(),
    titre: text().notNull(),
    message: text().notNull(),
    couleur: text().notNull(),
    image: text(),
    positions: jsonb().$type<Positions>().notNull(),
    valideLe: timestamp('valide_le', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('contenus_entreprise').on(t.entrepriseId, t.version)],
);
