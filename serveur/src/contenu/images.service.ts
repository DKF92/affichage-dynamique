import { createHash } from 'node:crypto';
import { existsSync, mkdirSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BadRequestException, Injectable } from '@nestjs/common';
import { CHEMINS } from '../chemins.js';

const PREFIXE = 'data:image/jpeg;base64,';

@Injectable()
export class ImagesService {
  readonly dossier = join(process.env.DOSSIER_DONNEES ?? CHEMINS.donnees, 'images');

  constructor() {
    mkdirSync(this.dossier, { recursive: true });
  }

  // Retourne l'adresse de l'image, par exemple /images/<entreprise>/ab12….jpg
  async enregistrer(entrepriseId: string, image: string): Promise<string> {
    // Sans dossier d'entreprise : image enregistrée avant les comptes.
    const existante = /^\/images\/((?:([a-f0-9-]{36})\/)?[a-f0-9]{64}\.jpg)$/.exec(image);
    if (existante && (existante[2] ?? entrepriseId) === entrepriseId) {
      if (existsSync(join(this.dossier, existante[1]))) return image;
      throw new BadRequestException("Cette image n'existe plus, choisissez-la de nouveau.");
    }
    const octets = image.startsWith(PREFIXE)
      ? Buffer.from(image.slice(PREFIXE.length), 'base64')
      : null;
    if (octets?.[0] !== 0xff || octets[1] !== 0xd8) {
      throw new BadRequestException('Image incorrecte.');
    }
    const nom = `${createHash('sha256').update(octets).digest('hex')}.jpg`;
    await mkdir(join(this.dossier, entrepriseId), { recursive: true });
    await writeFile(join(this.dossier, entrepriseId, nom), octets);
    return `/images/${entrepriseId}/${nom}`;
  }
}
