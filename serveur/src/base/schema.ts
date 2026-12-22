import { index, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import type { Zone } from '../contenu/zones.dto.js';
import { entreprises, utilisateurs } from './schema-comptes.js';

// Chaque clic sur « Valider » ajoute une ligne. Les écrans montrent la dernière de leur entreprise.
export const contenus = pgTable(
  'contenus',
  {
    entrepriseId: uuid('entreprise_id')
      .notNull()
      .references(() => entreprises.id, { onDelete: 'cascade' }),
    auteurId: uuid('auteur_id').references(() => utilisateurs.id, { onDelete: 'set null' }),
    version: integer().primaryKey().generatedAlwaysAsIdentity(),
    couleur: text().notNull(),
    zones: jsonb().$type<Zone[]>().notNull(), // de l'arrière vers l'avant
    valideLe: timestamp('valide_le', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('contenus_entreprise').on(t.entrepriseId, t.version)],
);
