import { createHash } from 'node:crypto';
import { existsSync, mkdirSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BadRequestException, Injectable } from '@nestjs/common';
import { CHEMINS } from '../chemins.js';

// Les premiers octets d'un fichier révèlent son vrai format, quel que soit celui annoncé.
const SIGNATURES = {
  jpg: Buffer.from([0xff, 0xd8, 0xff]),
  png: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
};

@Injectable()
export class ImagesService {
  readonly dossier = join(process.env.DOSSIER_DONNEES ?? CHEMINS.donnees, 'images');

  constructor() {
    mkdirSync(this.dossier, { recursive: true });
  }

  // Retourne l'adresse de l'image, par exemple /images/<entreprise>/ab12….jpg
  async enregistrer(entrepriseId: string, octets: unknown): Promise<string> {
    if (!Buffer.isBuffer(octets)) throw new BadRequestException('Image incorrecte.');
    const format = Object.entries(SIGNATURES).find(([, debut]) =>
      octets.subarray(0, debut.length).equals(debut),
    )?.[0];
    if (!format) throw new BadRequestException('Image incorrecte.');
    const nom = `${createHash('sha256').update(octets).digest('hex')}.${format}`;
    await mkdir(join(this.dossier, entrepriseId), { recursive: true });
    await writeFile(join(this.dossier, entrepriseId, nom), octets);
    return `/images/${entrepriseId}/${nom}`;
  }

  // Une affiche ne peut montrer que des images déjà enregistrées par la même entreprise.
  verifier(entrepriseId: string, adresse: string) {
    // Sans dossier d'entreprise : image enregistrée avant les comptes.
    const [, chemin, proprietaire = entrepriseId] =
      /^\/images\/((?:([a-f0-9-]{36})\/)?[a-f0-9]{64}\.(?:jpg|png))$/.exec(adresse) ?? [];
    if (!chemin || proprietaire !== entrepriseId) {
      throw new BadRequestException('Image incorrecte.');
    }
    if (!existsSync(join(this.dossier, chemin))) {
      throw new BadRequestException("Une image n'existe plus, choisissez-la de nouveau.");
    }
  }
}
