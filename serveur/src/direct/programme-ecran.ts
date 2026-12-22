import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { CHEMINS } from '../chemins.js';

// Numéro de la page écran installée, inscrit par ecran/construire.mjs. Vide si elle n'est pas construite.
export async function programmeEcran(): Promise<string> {
  const page = await readFile(join(CHEMINS.ecran, 'index.html'), 'utf8').catch(() => '');
  return /data-programme="([0-9a-f]+)"/.exec(page)?.[1] ?? '';
}
