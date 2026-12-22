import { join, resolve } from 'node:path';

const racine = resolve(import.meta.dirname, '../..');

export const CHEMINS = {
  env: join(racine, '.env'),
  donnees: join(racine, 'donnees'),
  gestion: join(racine, 'gestion/dist/gestion/browser'),
  ecran: join(racine, 'ecran/dist'),
  migrations: join(racine, 'serveur/drizzle'),
};
