import { readFile, rm, stat } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { extname } from 'node:path';
import { Worker } from 'node:worker_threads';
import sharp, { type Sharp } from 'sharp';
import { entree, type Examen, examiner, lancerFfmpeg, preparerFfmpeg } from './ffmpeg.js';

// Transforme n'importe quel fichier courant en un format que tous les écrans savent lire :
// JPEG ou PNG pour une image, MP4 (H.264 et AAC) pour une vidéo.
sharp.cache(false); // sinon Windows refuse de supprimer un fichier déjà lu

const COTE_IMAGE = 2560;
const COTE_VIDEO = 1920;
const PETIT_COTE_VIDEO = 1080;
const DUREE_MAX = 30 * 60;

export interface Resultat {
  type: 'image' | 'video';
  extension: 'jpg' | 'png' | 'mp4';
  largeur: number;
  hauteur: number;
  duree: number | null; // en secondes
}
// Où écrire : le fichier converti et son aperçu.
export interface Sorties {
  fichier: string;
  apercu: string;
}
interface Suivi {
  arret: AbortSignal;
  avancer(pourcent: number): void;
}

// Un problème à expliquer à la personne, contrairement à une panne du programme.
export class FichierRefuse extends Error {}

const PHOTOS_BRUTES = /\.(cr2|cr3|crw|nef|nrw|arw|srf|sr2|dng|orf|rw2|raf|pef|srw|x3f|3fr|iiq)$/i;

export async function convertir(
  source: string,
  nom: string,
  sorties: Sorties,
  suivi: Suivi,
): Promise<Resultat> {
  if (PHOTOS_BRUTES.test(nom)) {
    throw new FichierRefuse(
      "Les photos brutes d'appareil (RAW) ne sont pas lues. Exportez-la en JPG.",
    );
  }
  const infos = await sharp(source)
    .metadata()
    .catch(() => null);
  suivi.arret.throwIfAborted();
  if (infos) {
    if (infos.format === 'heif' && infos.compression === 'hevc') {
      const { width, height, data } = await lireHeic(source, suivi.arret);
      return ecrireImage(sharp(data, { raw: { width, height, channels: 4 } }), sorties);
    }
    if ((infos.pages ?? 1) > 1 && (infos.format === 'gif' || infos.format === 'webp')) {
      return convertirAnimation(source, sorties, suivi);
    }
    // Un SVG est lu en mémoire : lu depuis le disque, il pourrait inclure les fichiers voisins.
    const dessin = infos.format === 'svg';
    const image = dessin
      ? sharp(await readFile(source), { density: densite(infos.width, infos.height) })
      : sharp(source, { failOn: 'error' });
    return ecrireImage(image.autoOrient(), sorties);
  }

  await preparerFfmpeg().catch(() => {
    throw new FichierRefuse(
      "Le convertisseur de vidéos n'a pas pu être téléchargé. Vérifiez la connexion Internet de " +
        "l'ordinateur qui fait tourner l'application, puis ajoutez de nouveau le fichier.",
    );
  });
  const examen = await examiner(source, suivi.arret);
  if (!examen) throw new FichierRefuse("Ce fichier n'est ni une image ni une vidéo lisible.");
  if (examen.fixe) return convertirImageRare(source, sorties, suivi);
  return convertirVideo(source, examen, sorties, suivi);
}

// --- Images ---

async function ecrireImage(image: Sharp, { fichier, apercu }: Sorties): Promise<Resultat> {
  // Une image détourée reste transparente (PNG) ; une photo devient un JPEG, bien plus léger.
  const { data, info } = await image
    .resize(COTE_IMAGE, COTE_IMAGE, { fit: 'inside', withoutEnlargement: true })
    .toColourspace('srgb')
    .png({ compressionLevel: 1 })
    .toBuffer({ resolveWithObject: true })
    .catch(() => {
      throw new FichierRefuse('Cette image est abîmée ou beaucoup trop grande.');
    });
  const { isOpaque } = await sharp(data).stats();
  const resultat = isOpaque
    ? sharp(data).jpeg({ quality: 88, mozjpeg: true })
    : sharp(data).png({ compressionLevel: 9 });
  await resultat.toFile(fichier);
  await sharp(data)
    .resize(640, 640, { fit: 'inside', withoutEnlargement: true })
    .webp()
    .toFile(apercu);
  const { width: largeur, height: hauteur } = info;
  return { type: 'image', extension: isOpaque ? 'jpg' : 'png', largeur, hauteur, duree: null };
}

// Un dessin SVG n'a pas de pixels : on choisit la finesse qui donne une grande image nette.
function densite(largeur = 0, hauteur = 0) {
  const cote = Math.max(largeur, hauteur, 1);
  return Math.min(100_000, Math.max(1, (72 * COTE_IMAGE) / cote));
}

function lireHeic(source: string, signal: AbortSignal) {
  return new Promise<{ width: number; height: number; data: Uint8ClampedArray }>((pret, echec) => {
    // « .ts » pendant les tests, « .js » une fois le serveur construit.
    const travail = new Worker(new URL(`./lire-heic${extname(import.meta.url)}`, import.meta.url), {
      workerData: source,
    });
    const arreter = () => travail.terminate();
    signal.addEventListener('abort', arreter, { once: true });
    travail.once('message', pret);
    travail.once('error', () => echec(new FichierRefuse('Cette photo est abîmée ou incomplète.')));
    travail.once('exit', () => {
      signal.removeEventListener('abort', arreter);
      echec(new Error('Lecture interrompue')); // sans effet si la photo est déjà lue
    });
  });
}

// BMP, PSD, JPEG XL… : FFmpeg en tire une image simple.
async function convertirImageRare(source: string, sorties: Sorties, { arret }: Suivi) {
  const png = `${sorties.fichier}.png`;
  try {
    await executer(
      [...entree(source), '-frames:v', '1', '-update', '1', '-f', 'image2', '-y', png],
      { arret },
    );
    return await ecrireImage(sharp(png), sorties);
  } finally {
    await rm(png, { force: true });
  }
}

// --- Vidéos ---

// Une image animée devient une vidéo : elle se lit mieux sur une télévision. Un MP4 n'a pas de
// transparence, d'où le fond blanc.
async function convertirAnimation(source: string, sorties: Sorties, suivi: Suivi) {
  const gif = `${sorties.fichier}.gif`;
  try {
    await sharp(source, { animated: true }).flatten({ background: '#ffffff' }).gif().toFile(gif);
    await preparerFfmpeg();
    const examen = await examiner(gif, suivi.arret);
    if (!examen) throw new FichierRefuse("Cette image animée n'est pas lisible.");
    return await convertirVideo(gif, examen, sorties, suivi);
  } finally {
    await rm(gif, { force: true });
  }
}

async function convertirVideo(
  source: string,
  examen: Examen,
  { fichier, apercu }: Sorties,
  { arret, avancer }: Suivi,
): Promise<Resultat> {
  if (examen.duree > DUREE_MAX) {
    throw new FichierRefuse('Vidéo trop longue : 30 minutes au maximum.');
  }
  const suivi = {
    arret,
    avancer: (secondes: number) => {
      if (examen.duree) avancer(Math.min(99, Math.round((100 * secondes) / examen.duree)));
    },
  };
  // Le lieu et l'appareil, souvent inscrits par les téléphones, ne partent pas aux écrans.
  const commun = [...entree(source), '-map', '0:V:0', '-map', '0:a:0?', '-map_metadata', '-1'];
  const son = ['-c:a', 'aac', '-b:a', '128k', '-ac', '2', '-ar', '48000'];
  const fin = ['-map_chapters', '-1', '-movflags', '+faststart', '-f', 'mp4', '-y', fichier];
  const encoder = (couleurs: string[]) =>
    executer(
      [
        ...commun,
        ...['-vf', ['bwdif=deint=interlaced', REDUIRE, ...couleurs, 'format=yuv420p'].join(',')],
        ...['-fpsmax', '30', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21'],
        ...['-profile:v', 'high', '-level:v', '4.1', '-maxrate', '8M', '-bufsize', '16M'],
        ...['-threads', String(coeurs), ...son, ...fin],
      ],
      suivi,
    );

  if (dejaLisible(examen)) {
    // Déjà au bon format : on recopie les images telles quelles, en quelques secondes.
    await executer([...commun, '-c:v', 'copy', ...son, ...fin], suivi).catch((erreur) => {
      arret.throwIfAborted();
      if (!(erreur instanceof FichierRefuse)) throw erreur;
      return encoder([]);
    });
  } else {
    // Les téléphones récents filment en HDR : sans ce réglage, les couleurs seraient délavées.
    const hdr = /smpte2084|arib-std-b67/.test(examen.pixels);
    await encoder(hdr ? [EN_COULEURS_NORMALES] : []);
  }

  const obtenu = await examiner(fichier, arret);
  if (!obtenu || !(await stat(fichier)).size) {
    throw new FichierRefuse('Cette vidéo est abîmée ou incomplète.');
  }
  // L'aperçu est pris après une seconde : beaucoup de vidéos commencent par une image noire.
  const instant = String(Math.min(1, obtenu.duree / 2));
  await executer(
    [
      '-ss',
      instant,
      ...entree(fichier),
      '-frames:v',
      '1',
      '-q:v',
      '4',
      '-update',
      '1',
      '-f',
      'image2',
      '-y',
      apercu,
    ],
    { arret },
  );
  return {
    type: 'video',
    extension: 'mp4',
    largeur: obtenu.largeur,
    hauteur: obtenu.hauteur,
    duree: obtenu.duree,
  };
}

const coeurs = Math.max(1, Math.floor(availableParallelism() / 2));

// Tient dans 1920 × 1080, ou 1080 × 1920 en portrait, sans déformation ni agrandissement. Le format
// H.264 veut des dimensions paires.
const echelle = `min(1,min(${COTE_VIDEO}/max(iw*sar,ih),${PETIT_COTE_VIDEO}/min(iw*sar,ih)))`;
const REDUIRE = `scale=w='max(2,trunc(iw*sar*${echelle}/2)*2)':h='max(2,trunc(ih*${echelle}/2)*2)',setsar=1`;
const EN_COULEURS_NORMALES = [
  'zscale=t=linear:npl=100',
  'format=gbrpf32le',
  'zscale=p=bt709',
  'tonemap=tonemap=hable:desat=0',
  'zscale=t=bt709:m=bt709:r=tv',
].join(',');

function dejaLisible(e: Examen) {
  return (
    e.codec === 'h264' &&
    /^yuv420p(\(|$)/.test(e.pixels) &&
    !/top|bottom|smpte2084|arib-std-b67/.test(e.pixels) && // ni entrelacée, ni HDR
    Math.max(e.largeur, e.hauteur) <= COTE_VIDEO &&
    Math.min(e.largeur, e.hauteur) <= PETIT_COTE_VIDEO &&
    e.cadence > 0 &&
    e.cadence <= 30.5 &&
    e.debit > 0 &&
    e.debit <= 12_000 &&
    e.carres &&
    !e.tournee
  );
}

async function executer(options: string[], suivi: Parameters<typeof lancerFfmpeg>[1]) {
  const { code, texte } = await lancerFfmpeg(options, suivi);
  if (code === 0) return;
  if (/No space left/i.test(texte)) throw new FichierRefuse('Le disque du serveur est plein.');
  throw new FichierRefuse(
    "Ce fichier n'a pas pu être converti : il est abîmé ou trop particulier.",
  );
}
