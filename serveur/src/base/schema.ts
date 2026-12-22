import { integer, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

// Centre du texte, en pourcentage de l'écran. null = position proposée par l'application.
export type Position = { x: number; y: number } | null;
export type Positions = { portrait: Position; paysage: Position };

// Chaque clic sur « Valider » ajoute une ligne. Les écrans montrent la dernière.
export const contenus = pgTable('contenus', {
  version: integer().primaryKey().generatedAlwaysAsIdentity(),
  titre: text().notNull(),
  message: text().notNull(),
  couleur: text().notNull(),
  image: text(),
  positions: jsonb().$type<Positions>().notNull(),
  valideLe: timestamp('valide_le', { withTimezone: true }).notNull().defaultNow(),
});
