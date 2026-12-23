import { randomUUID } from 'node:crypto';
import { createWriteStream, existsSync, mkdirSync } from 'node:fs';
import { mkdir, readdir, rename, rm, stat, statfs } from 'node:fs/promises';
import type { IncomingMessage } from 'node:http';
import { join } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
  PayloadTooLargeException,
} from '@nestjs/common';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import sharp from 'sharp';
import { AffichagesService } from '../affichages/affichages.service.js';
import { BaseService } from '../base/base.service.js';
import { type EtatMedia, medias } from '../base/schema.js';
import { entreprises } from '../base/schema-comptes.js';
import { CHEMINS } from '../chemins.js';
import { JournalService } from '../comptes/journal.service.js';
import type { Connecte } from '../comptes/sessions.service.js';
import type { Zone } from '../contenu/zones.dto.js';
import { DirectService } from '../direct/direct.service.js';
import { convertir, FichierRefuse } from './conversion.js';

// Ce que reçoit la page de gestion. À garder identique à commun/contenu.ts.
export interface Media {
  id: string;
  nom: string;
  etat: EtatMedia;
  probleme: string | null;
  type: 'image' | 'video' | null;
  adresse: string | null;
  apercu: string | null;
  largeur: number | null;
  hauteur: number | null;
  duree: number | null;
  poids: number;
  creeLe: Date;
  progres?: number; // de 0 à 99, pendant la conversion
}

const COLONNES = {
  id: medias.id,
  nom: medias.nom,
  etat: medias.etat,
  probleme: medias.probleme,
  type: medias.type,
  adresse: medias.adresse,
  apercu: medias.apercu,
  largeur: medias.largeur,
  hauteur: medias.hauteur,
  duree: medias.duree,
  poids: medias.poids,
  creeLe: medias.creeLe,
};

const Go = 1024 ** 3;
const POIDS_MAX = 2 * Go;
const RESERVE = Go; // place à toujours laisser libre sur le disque
const INTROUVABLE = "Ce fichier n'existe plus.";

const UUID = '[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}';
const ADRESSES = {
  image: [
    new RegExp(`^/medias/(${UUID})/${UUID}\\.(?:jpg|png)$`),
    // Avant la médiathèque. Sans dossier d'entreprise : avant les comptes.
    new RegExp(`^/images/(?:(${UUID})/)?[a-f0-9]{64}\\.(?:jpg|png)$`),
  ],
  video: [new RegExp(`^/medias/(${UUID})/${UUID}\\.mp4$`)],
};

@Injectable()
export class MediasService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly log = new Logger('Médiathèque');
  private readonly donnees = process.env.DOSSIER_DONNEES ?? CHEMINS.donnees;
  readonly dossier = join(this.donnees, 'medias'); // fichiers prêts, servis aux écrans
  readonly anciennesImages = join(this.donnees, 'images');
  private readonly depot = join(this.donnees, 'medias-en-attente'); // fichiers d'origine

  private readonly file: string[] = []; // identifiants à convertir, un à la fois
  private travail: Promise<void> | null = null;
  private enCours: { id: string; arret: AbortController; progres: number } | null = null;
  private ferme = false;

  constructor(
    private readonly base: BaseService,
    private readonly direct: DirectService,
    private readonly affichages: AffichagesService,
    private readonly journal: JournalService,
  ) {
    for (const d of [this.dossier, this.anciennesImages, this.depot]) {
      mkdirSync(d, { recursive: true });
    }
  }

  async lister(entrepriseId: string): Promise<Media[]> {
    const lignes = await this.base.db
      .select(COLONNES)
      .from(medias)
      .where(eq(medias.entrepriseId, entrepriseId))
      .orderBy(desc(medias.creeLe), asc(medias.id));
    return lignes.map((media) => this.completer(media));
  }

  private completer(media: Media): Media {
    return media.id === this.enCours?.id ? { ...media, progres: this.enCours.progres } : media;
  }

  private annoncer(entrepriseId: string, type: string, data: object) {
    this.direct.diffuser(
      (poste) => poste.role === 'gestion' && poste.entrepriseId === entrepriseId,
      type,
      data,
    );
  }

  // --- Déposer ---

  async deposer(moi: Connecte, nom: string, flux: IncomingMessage): Promise<Media> {
    const annonce = Number(flux.headers['content-length'] ?? 0);
    if (annonce > POIDS_MAX) throw this.tropLourd();
    const { bavail, bsize } = await statfs(this.depot);
    if (bavail * bsize < annonce * 2 + RESERVE) {
      throw new HttpException('Il ne reste pas assez de place sur le disque du serveur.', 507);
    }

    const id = randomUUID();
    const source = join(this.depot, id);
    let poids = 0;
    const peser = new Transform({
      transform: (morceau: Buffer, _, suite) => {
        poids += morceau.length;
        suite(poids > POIDS_MAX ? this.tropLourd() : null, morceau);
      },
    });
    try {
      await pipeline(flux, peser, createWriteStream(source));
      if (!poids) throw new BadRequestException('Ce fichier est vide.');
      const [media] = await this.base.db
        .insert(medias)
        .values({ id, entrepriseId: moi.entrepriseId, auteurId: moi.id, nom, poids })
        .returning(COLONNES);
      this.annoncer(moi.entrepriseId, 'media', media);
      this.ajouterAuTravail(id);
      await this.journal.noter(moi, `a ajouté « ${nom} » à la médiathèque`);
      return media;
    } catch (erreur) {
      if (!this.file.includes(id) && this.enCours?.id !== id) await rm(source, { force: true });
      throw erreur;
    }
  }

  private tropLourd() {
    return new PayloadTooLargeException('Fichier trop lourd : 2 Go au maximum.');
  }

  // --- Convertir, un fichier à la fois ---

  private ajouterAuTravail(...ids: string[]) {
    this.file.push(...ids);
    this.travail ??= this.travailler().finally(() => {
      this.travail = null;
      if (this.file.length && !this.ferme) this.ajouterAuTravail(); // arrivé à l'instant
    });
  }

  private async travailler() {
    for (let id = this.file.shift(); id && !this.ferme; id = this.file.shift()) {
      try {
        await this.traiter(id);
      } catch (erreur) {
        // Un arrêt voulu (fichier supprimé, serveur qui se ferme) n'est pas une panne.
        const voulu = (erreur as Error).name === 'AbortError';
        if (!voulu) this.log.error(`Conversion ${id} : ${erreur}`);
      }
    }
  }

  private async traiter(id: string) {
    const arret = new AbortController();
    const enCours = { id, arret, progres: 0 };
    this.enCours = enCours;
    // Écrits à part, puis mis en place une fois complets.
    const essai = join(this.depot, `${id}-${randomUUID()}`);
    const sorties = { fichier: `${essai}-fichier`, apercu: `${essai}-apercu` };
    const source = join(this.depot, id);
    try {
      const [ligne] = await this.base.db
        .update(medias)
        .set({ etat: 'conversion' })
        .where(eq(medias.id, id))
        .returning({ ...COLONNES, entrepriseId: medias.entrepriseId });
      if (!ligne) return; // supprimé entre-temps
      const { entrepriseId, ...media } = ligne;
      const annoncer = () => this.annoncer(entrepriseId, 'media', this.completer(media));
      annoncer();

      let dernier = 0;
      const suite = await convertir(source, media.nom, sorties, {
        arret: arret.signal,
        avancer: (progres) => {
          enCours.progres = progres;
          if (Date.now() - dernier < 1000) return;
          dernier = Date.now();
          annoncer();
        },
      })
        .then(async ({ extension, ...resultat }) => {
          const adresse = `/medias/${entrepriseId}/${id}.${extension}`;
          const apercu = `/medias/${entrepriseId}/${id}-apercu.${resultat.type === 'video' ? 'jpg' : 'webp'}`;
          const { size: poids } = await stat(sorties.fichier);
          arret.signal.throwIfAborted();
          await mkdir(join(this.dossier, entrepriseId), { recursive: true });
          await rename(sorties.fichier, this.chemin(adresse));
          await rename(sorties.apercu, this.chemin(apercu));
          return { ...resultat, etat: 'pret' as const, adresse, apercu, poids };
        })
        .catch((erreur) => {
          arret.signal.throwIfAborted();
          if (!(erreur instanceof FichierRefuse)) this.log.error(`${media.nom} : ${erreur}`);
          const probleme =
            erreur instanceof FichierRefuse ? erreur.message : "La conversion n'a pas fonctionné.";
          return { etat: 'echec' as const, probleme };
        });

      const [fini] = await this.base.db
        .update(medias)
        .set(suite)
        .where(eq(medias.id, id))
        .returning(COLONNES);
      this.enCours = null;
      if (fini) this.annoncer(entrepriseId, 'media', fini);
      else if (suite.etat === 'pret') await this.effacer(suite.adresse, suite.apercu);
      await rm(source, { force: true });
    } finally {
      this.enCours = null;
      await rm(sorties.fichier, { force: true }).catch(() => {});
      await rm(sorties.apercu, { force: true }).catch(() => {});
    }
  }

  // --- Supprimer ---

  async supprimer(moi: Connecte, id: string) {
    const celui = and(eq(medias.id, id), eq(medias.entrepriseId, moi.entrepriseId));
    const [media] = await this.base.db.select(COLONNES).from(medias).where(celui);
    if (!media) throw new NotFoundException(INTROUVABLE);
    const utilise = [...(await this.affichages.charger(moi.entrepriseId)).values()].find((a) =>
      a.contenu.zones.some((zone) => media.adresse && adresseDe(zone) === media.adresse),
    );
    if (utilise) {
      throw new ConflictException(
        `« ${media.nom} » est montré par l'affichage « ${utilise.nom} ». Retirez-le d'abord de cet affichage.`,
      );
    }
    await this.base.db.delete(medias).where(celui);
    if (this.enCours?.id === id) this.enCours.arret.abort();
    const rang = this.file.indexOf(id);
    if (rang >= 0) this.file.splice(rang, 1);
    this.annoncer(moi.entrepriseId, 'media-supprime', { id });
    await this.effacer(media.adresse, media.apercu);
    await rm(join(this.depot, id), { force: true }).catch(() => {}); // sinon, au prochain démarrage
    await this.journal.noter(moi, `a supprimé « ${media.nom} » de la médiathèque`);
  }

  private async effacer(...adresses: (string | null)[]) {
    for (const adresse of adresses) {
      if (!adresse) continue;
      await rm(this.chemin(adresse), { force: true }).catch((e) => this.log.warn(String(e)));
    }
  }

  private chemin(adresse: string) {
    return join(this.donnees, adresse);
  }

  // Une affiche ne peut montrer que des fichiers déjà prêts, de la même entreprise.
  verifier(entrepriseId: string, zones: Zone[]) {
    for (const zone of zones) {
      if (zone.type !== 'image' && zone.type !== 'video') continue;
      const adresse = adresseDe(zone)!;
      const nom = zone.type === 'image' ? 'image' : 'vidéo';
      const trouvee = ADRESSES[zone.type].map((modele) => modele.exec(adresse)).find(Boolean);
      if (!trouvee || (trouvee[1] ?? entrepriseId) !== entrepriseId) {
        throw new BadRequestException(`${zone.type === 'image' ? 'Image' : 'Vidéo'} incorrecte.`);
      }
      if (!existsSync(this.chemin(adresse))) {
        throw new BadRequestException(`Une ${nom} n'existe plus, choisissez-la de nouveau.`);
      }
    }
  }

  // --- Démarrage et arrêt ---

  async onApplicationBootstrap() {
    // Reprend les conversions interrompues par un arrêt, et jette ce qui n'appartient plus à rien.
    const restants = await this.base.db
      .select({ id: medias.id })
      .from(medias)
      .where(inArray(medias.etat, ['attente', 'conversion']))
      .orderBy(asc(medias.creeLe));
    const ids = restants.map(({ id }) => id);
    for (const nom of await readdir(this.depot)) {
      if (!ids.includes(nom)) await rm(join(this.depot, nom), { force: true }).catch(() => {});
    }
    if (ids.length) this.ajouterAuTravail(...ids);
    this.reprise = this.reprendreAnciennes().catch((e) => this.log.error(`Reprise : ${e}`));
  }
  private reprise: Promise<void> = Promise.resolve();

  // Les images envoyées avant la médiathèque y entrent aussi, sans changer d'adresse.
  private async reprendreAnciennes() {
    const { db } = this.base;
    const connues = new Set((await db.select({ a: medias.adresse }).from(medias)).map((m) => m.a));
    for (const { id: entrepriseId } of await db.select({ id: entreprises.id }).from(entreprises)) {
      const dossier = join(this.anciennesImages, entrepriseId);
      for (const nom of await readdir(dossier).catch(() => [])) {
        const adresse = `/images/${entrepriseId}/${nom}`;
        if (this.ferme) return;
        if (connues.has(adresse) || !ADRESSES.image[1].test(adresse)) continue;
        const source = join(dossier, nom);
        const { width, height } = await sharp(source)
          .metadata()
          .catch(() => ({ width: 0, height: 0 }));
        if (!width) continue;
        const { size: poids, mtime: creeLe } = await stat(source);
        const apercu = `/medias/${entrepriseId}/${randomUUID()}-apercu.webp`;
        await mkdir(join(this.dossier, entrepriseId), { recursive: true });
        await sharp(source)
          .resize(640, 640, { fit: 'inside', withoutEnlargement: true })
          .webp()
          .toFile(this.chemin(apercu));
        const jour = creeLe.toLocaleDateString('fr-FR');
        await db.insert(medias).values({
          ...{ entrepriseId, nom: `Image du ${jour}`, etat: 'pret', type: 'image' },
          ...{ adresse, apercu, largeur: width, hauteur: height, poids, creeLe },
        });
      }
    }
  }

  // Avant la fermeture de la base : la conversion en cours sera refaite au prochain démarrage.
  async onModuleDestroy() {
    this.ferme = true;
    this.enCours?.arret.abort();
    await Promise.all([this.travail, this.reprise]);
  }
}

function adresseDe(zone: Zone): string | null {
  if (zone.type === 'image') return zone.image;
  return zone.type === 'video' ? zone.video : null;
}
