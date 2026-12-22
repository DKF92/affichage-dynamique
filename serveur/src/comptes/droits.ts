import type { Role } from '../base/schema-comptes.js';

export type Droit =
  | 'publier' // changer ce que montrent les écrans
  | 'ecrans' // relier un nouvel écran
  | 'administrer'; // équipe, réglages de l'entreprise, journal

export const DROITS: Record<Role, Droit[]> = {
  lecteur: [],
  editeur: ['publier', 'ecrans'],
  administrateur: ['publier', 'ecrans', 'administrer'],
};
export const ROLES = Object.keys(DROITS) as Role[];
export const NOMS_ROLES: Record<Role, string> = {
  lecteur: 'Lecteur',
  editeur: 'Éditeur',
  administrateur: 'Administrateur',
};
