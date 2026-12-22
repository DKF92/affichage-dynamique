import { integer, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import type { Zone } from '../contenu/zones.dto.js';

// Chaque clic sur « Valider » ajoute une ligne. Les écrans montrent la dernière.
export const contenus = pgTable('contenus', {
  version: integer().primaryKey().generatedAlwaysAsIdentity(),
  couleur: text().notNull(),
  zones: jsonb().$type<Zone[]>().notNull(), // de l'arrière vers l'avant
  valideLe: timestamp('valide_le', { withTimezone: true }).notNull().defaultNow(),
});
