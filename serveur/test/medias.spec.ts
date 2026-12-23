import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import ffmpeg from 'ffmpeg-static';
import sharp from 'sharp';
import { AppModule } from '../src/app.module.js';
import { configurer } from '../src/configurer.js';
import { examiner, lireExamen, preparerFfmpeg } from '../src/medias/ffmpeg.js';

const donnees = mkdtempSync(join(tmpdir(), 'medias-'));
const essais = mkdtempSync(join(tmpdir(), 'essais-'));
let app: NestExpressApplication;
let base: string;
let cookie = '';

async function lancer() {
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication<NestExpressApplication>({
    forceCloseConnections: true,
    bodyParser: false,
  });
  configurer(app);
  await app.listen(0, '127.0.0.1');
  base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;
}

const demander = (methode: string, chemin: string, corps?: BodyInit, type = 'application/json') =>
  fetch(`${base}/api/${chemin}`, {
    method: methode,
    headers: { 'Content-Type': type, Cookie: cookie },
    body: corps,
  });
const lister = async () => (await demander('GET', 'medias')).json();
const envoyer = (nom: string, octets: Buffer) =>
  demander(
    'POST',
    `medias?nom=${encodeURIComponent(nom)}`,
    new Uint8Array(octets),
    'application/octet-stream',
  );
const attendre = (id: string) =>
  vi.waitFor(
    async () => {
      const media = (await lister()).find((m: any) => m.id === id);
      expect(['pret', 'echec']).toContain(media.etat);
      return media;
    },
    { timeout: 30_000, interval: 50 },
  );
const deposer = async (nom: string, octets: Buffer) =>
  attendre((await (await envoyer(nom, octets)).json()).id);

// Fabrique une vidéo d'essai avec FFmpeg.
function filmer(nom: string, ...options: string[]) {
  const fichier = join(essais, nom);
  execFileSync(ffmpeg as unknown as string, ['-v', 'error', ...options, '-y', fichier], {
    stdio: 'pipe',
  });
  return readFileSync(fichier);
}
const mire = (taille: string, cadence = 25) => [
  ...['-f', 'lavfi', '-i', `testsrc2=s=${taille}:r=${cadence}:d=1`],
];
const SON = ['-f', 'lavfi', '-i', 'sine=d=1'];

const affiche = (zone: object) => {
  const place = { x: 0, y: 0, l: 100, h: 100, rotation: 0 };
  const commun = { id: 'z1', places: { portrait: place, paysage: place } };
  const reglages = { opacite: 100, arrondi: 0, ajustement: 'floue' };
  return JSON.stringify({ couleur: '#112233', zones: [{ ...commun, ...reglages, ...zone }] });
};
let affichage: string;
const valider = (zone: object) =>
  demander('POST', `affichages/${affichage}/contenu`, affiche(zone));

beforeAll(async () => {
  process.env.DOSSIER_DONNEES = donnees;
  await preparerFfmpeg();
  await lancer();
  const compte = {
    entreprise: 'Four',
    nom: 'Ana',
    email: 'a@exemple.fr',
    motDePasse: 'trois pains',
  };
  const reponse = await demander('POST', 'inscription', JSON.stringify(compte));
  cookie = reponse.headers.get('set-cookie')!.split(';')[0];
  affichage = (await (await demander('POST', 'affichages', '{"nom":"Vitrine"}')).json()).id;
}, 60_000);
afterAll(() => app.close());

describe('Images', () => {
  const fond = { r: 200, g: 60, b: 20 };
  const photo = () => sharp({ create: { width: 90, height: 60, channels: 3, background: fond } });
  const detouree = () =>
    sharp({ create: { width: 90, height: 60, channels: 4, background: { ...fond, alpha: 0.4 } } });

  it.each([
    ['photo.jpg', () => photo().jpeg().toBuffer(), 'jpg'],
    ['photo.png', () => photo().png().toBuffer(), 'jpg'],
    ['photo.tiff', () => photo().tiff().toBuffer(), 'jpg'],
    ['photo.avif', () => photo().avif().toBuffer(), 'jpg'],
    ['fixe.gif', () => photo().gif().toBuffer(), 'jpg'],
    ['logo.webp', () => detouree().webp({ lossless: true }).toBuffer(), 'png'],
    ['imprimeur.jpg', () => photo().toColourspace('cmyk').jpeg().toBuffer(), 'jpg'],
    ['photo.bmp', async () => filmer('p.bmp', ...mire('90x60'), '-frames:v', '1'), 'jpg'],
    // Le nom ne compte pas, seulement le contenu.
    ['sans-extension', () => photo().webp().toBuffer(), 'jpg'],
  ])('convertit %s', async (nom, fabriquer, extension) => {
    const media = await deposer(nom, await fabriquer());
    expect(media).toMatchObject({ etat: 'pret', type: 'image', nom, largeur: 90, hauteur: 60 });
    const reponse = await fetch(base + media.adresse);
    expect(reponse.headers.get('content-type')).toBe(`image/${extension.replace('jpg', 'jpeg')}`);
    const infos = await sharp(Buffer.from(await reponse.arrayBuffer())).metadata();
    expect([infos.width, infos.height, infos.space]).toEqual([90, 60, 'srgb']);
    expect((await fetch(base + media.apercu)).headers.get('content-type')).toBe('image/webp');
  });

  it('redresse une photo prise en portrait et retire le lieu de prise de vue', async () => {
    const octets = await photo()
      .withExif({ IFD0: { Copyright: 'secret' } })
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer();
    const media = await deposer('portrait.jpg', octets);
    expect(media).toMatchObject({ largeur: 60, hauteur: 90 });
    const obtenu = Buffer.from(await (await fetch(base + media.adresse)).arrayBuffer());
    expect((await sharp(obtenu).metadata()).exif).toBeUndefined();
  });

  it('rend net un petit dessin SVG, sans exécuter ce qu’il contient', async () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10" onload="alert(1)">
      <rect width="20" height="10" fill="red"/></svg>`;
    const media = await deposer('logo.svg', Buffer.from(svg));
    expect(media.adresse).toMatch(/\.(jpg|png)$/);
    expect(media.largeur).toBeGreaterThan(1900);
    expect(media.largeur / media.hauteur).toBeCloseTo(2, 1);
  });
});

describe('Vidéos', () => {
  const lireSortie = async ({ adresse }: any) => (await examiner(join(donnees, adresse)))!;

  it.each([
    ['webm', () => filmer('a.webm', ...mire('320x240'), '-c:v', 'libvpx-vp9')],
    ['mov', () => filmer('b.mov', ...mire('320x240', 60), ...SON, '-c:v', 'libx265')],
    ['avi', () => filmer('c.avi', ...mire('320x240'), '-c:v', 'mpeg4')],
    ['wmv', () => filmer('d.wmv', ...mire('320x240'))],
    ['mpg', () => filmer('e.mpg', ...mire('320x240'))],
    ['mkv', () => filmer('f.mkv', ...mire('320x240'), '-pix_fmt', 'yuv444p')],
    ['gif animé', () => filmer('g.gif', ...mire('320x240', 10))],
    ['mp4 déjà lisible', () => filmer('h.mp4', ...mire('320x240'), ...SON, '-pix_fmt', 'yuv420p')],
  ])('convertit : %s', async (nom, fabriquer) => {
    const media = await deposer(nom, fabriquer());
    expect(media).toMatchObject({ etat: 'pret', type: 'video', largeur: 320, hauteur: 240 });
    expect(media.duree).toBeGreaterThan(0.8);
    const sortie = await lireSortie(media);
    expect(sortie).toMatchObject({ codec: 'h264' });
    expect(sortie.pixels).toMatch(/^yuv420p\b/);
    expect(sortie.cadence).toBeLessThanOrEqual(30);
    // Une télévision demande souvent la vidéo par morceaux.
    const reponse = await fetch(base + media.adresse, { headers: { Range: 'bytes=0-99' } });
    expect([reponse.status, reponse.headers.get('content-type')]).toEqual([206, 'video/mp4']);
    expect((await fetch(base + media.apercu)).headers.get('content-type')).toBe('image/jpeg');
  });

  it('réduit une vidéo 4K, redresse une vidéo de téléphone et garde les proportions', async () => {
    const quatreK = filmer('4k.mp4', ...mire('3840x2160', 5), '-preset', 'ultrafast');
    expect(await deposer('4k.mp4', quatreK)).toMatchObject({ largeur: 1920, hauteur: 1080 });
    filmer('t.mp4', ...mire('640x360'), '-pix_fmt', 'yuv420p');
    const couchee = join(essais, 't.mp4');
    const tournee = filmer('u.mp4', '-display_rotation', '90', '-i', couchee, '-c', 'copy');
    const media = await deposer('telephone.mp4', tournee);
    expect(media).toMatchObject({ largeur: 360, hauteur: 640 });
    expect((await lireSortie(media)).tournee).toBe(false);
    const large = filmer('l.avi', ...mire('320x240'), '-vf', 'setsar=2/1', '-c:v', 'mpeg4');
    expect(await deposer('large.avi', large)).toMatchObject({ largeur: 640, hauteur: 240 });
  });

  it('ramène une vidéo HDR à des couleurs normales', async () => {
    const hdr = filmer(
      'hdr.mov',
      ...mire('320x240'),
      ...['-vf', 'format=yuv420p10le,setparams=color_primaries=bt2020:color_trc=arib-std-b67'],
      ...['-c:v', 'libx265', '-colorspace', 'bt2020nc', '-color_trc', 'arib-std-b67'],
      ...[
        '-color_primaries',
        'bt2020',
        '-x265-params',
        'transfer=arib-std-b67:colormatrix=bt2020nc',
      ],
    );
    const media = await deposer('iphone.mov', hdr);
    expect(media.etat).toBe('pret');
    expect((await lireSortie(media)).pixels).toContain('bt709');
  });

  it('lit la description donnée par FFmpeg', () => {
    const texte = `Input #0, matroska,webm, from 'file:x':
  Duration: 01:02:03.50, start: 0.000000, bitrate: 900 kb/s
  Stream #0:0: Video: mjpeg, yuvj420p, 500x500, 90k tbr (attached pic)
  Stream #0:1(fra): Video: h264 (High) (avc1 / 0x31637661), yuv420p(tv, bt709, top first), 1440x1080 [SAR 4:3 DAR 16:9], 4985 kb/s, 25 fps, 50 tbr`;
    expect(lireExamen(texte)).toEqual({
      fixe: false,
      duree: 3723.5,
      codec: 'h264',
      pixels: 'yuv420p(tv, bt709, top first)',
      largeur: 1440,
      hauteur: 1080,
      cadence: 25,
      debit: 4985,
      tournee: false,
      carres: false,
    });
    expect(lireExamen("Input #0, mp3, from 'x':\n  Stream #0:0: Audio: mp3")).toBeNull();
  });
});

describe('Fichiers refusés', () => {
  const secret = join(essais, 'secret.mp4');
  it.each([
    ['notes.txt', () => Buffer.from('Bonjour'), /ni une image ni une vidéo/],
    ['musique.mp3', () => filmer('m.mp3', ...SON), /ni une image ni une vidéo/],
    ['photo.NEF', () => Buffer.from('II*'), /RAW/],
    ['abimee.png', () => Buffer.from('89504e470d0a1a0a00', 'hex'), /./],
    // Fichiers qui en désignent d'autres, pour faire lire au serveur ce qu'il ne doit pas montrer.
    [
      'liste.mp4',
      () => Buffer.from(`#EXTM3U\n#EXTINF:1,\nfile:${secret}\n#EXT-X-ENDLIST\n`),
      /ni une/,
    ],
    ['suite.mp4', () => Buffer.from(`ffconcat version 1.0\nfile '${secret}'\n`), /ni une/],
  ])('%s', async (nom, fabriquer, message) => {
    filmer('secret.mp4', ...mire('64x64'));
    const media = await deposer(nom, fabriquer());
    expect(media).toMatchObject({ etat: 'echec', adresse: null });
    expect(media.probleme).toMatch(message);
    expect((await demander('DELETE', `medias/${media.id}`)).status).toBe(204);
  });

  it('un SVG ne peut pas inclure un fichier du serveur', async () => {
    const rouge = join(essais, 'rouge.png');
    await sharp({ create: { width: 9, height: 9, channels: 3, background: 'red' } }).toFile(rouge);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"
      width="50" height="50"><image xlink:href="file://${rouge}" width="50" height="50"/></svg>`;
    const media = await deposer('piege.svg', Buffer.from(svg));
    const { channels } = await sharp(join(donnees, media.adresse)).stats();
    expect(channels.every(({ max }) => max === 0)).toBe(true); // resté vide
  });

  it('un fichier vide ou sans nom', async () => {
    expect((await envoyer('vide.png', Buffer.alloc(0))).status).toBe(400);
    expect((await envoyer('', Buffer.from('a'))).status).toBe(400);
  });
});

it('ne supprime pas un fichier montré par un écran, puis efface tout', async () => {
  const media = await deposer('v.mp4', filmer('v.mp4', ...mire('320x240')));
  const reponse = await valider({ type: 'video', video: media.adresse });
  expect((await reponse.json()).contenu.zones[0].video).toBe(media.adresse);
  // Une vidéo ne se fait pas passer pour une image, et l'inverse.
  expect((await valider({ type: 'image', image: media.adresse })).status).toBe(400);

  const refus = await demander('DELETE', `medias/${media.id}`);
  expect(refus.status).toBe(409);
  expect((await refus.json()).message).toContain('Vitrine');

  await valider({ type: 'forme', forme: 'ellipse', couleur: '#ffcc00' });
  expect((await demander('DELETE', `medias/${media.id}`)).status).toBe(204);
  expect((await lister()).some((m: any) => m.id === media.id)).toBe(false);
  expect((await fetch(base + media.adresse)).status).toBe(404);
  expect((await valider({ type: 'video', video: media.adresse })).status).toBe(400);
});

it('abandonne la conversion d’un fichier supprimé', async () => {
  const lourde = filmer(
    'x.mkv',
    '-f',
    'lavfi',
    '-i',
    'testsrc2=s=1280x720:r=30:d=20',
    '-c:v',
    'mjpeg',
  );
  const { id } = await (await envoyer('x.mkv', lourde)).json();
  await vi.waitFor(async () => {
    expect((await lister()).find((m: any) => m.id === id).etat).toBe('conversion');
  });
  expect((await demander('DELETE', `medias/${id}`)).status).toBe(204);
  await vi.waitFor(() => expect(readdirSync(join(donnees, 'medias-en-attente'))).toEqual([]), 5000);
}, 30_000);

it('reprend une conversion interrompue et range les anciennes images', async () => {
  const video = filmer(
    'r.mkv',
    '-f',
    'lavfi',
    '-i',
    'testsrc2=s=1280x720:r=30:d=8',
    '-c:v',
    'mjpeg',
  );
  const { id } = await (await envoyer('r.mkv', video)).json();
  await vi.waitFor(async () => {
    expect((await lister()).find((m: any) => m.id === id).etat).toBe('conversion');
  });
  await app.close();

  const [entreprise] = readdirSync(join(donnees, 'medias'));
  const nom = `${'a'.repeat(64)}.png`;
  mkdirSync(join(donnees, 'images', entreprise), { recursive: true });
  const ancienne = sharp({ create: { width: 7, height: 5, channels: 3, background: 'red' } }).png();
  writeFileSync(join(donnees, 'images', entreprise, nom), await ancienne.toBuffer());

  await lancer();
  expect((await attendre(id)).etat).toBe('pret');
  const image = `/images/${entreprise}/${nom}`;
  await vi.waitFor(async () => {
    expect((await lister()).find((m: any) => m.adresse === image)).toMatchObject({ largeur: 7 });
  });
  expect((await valider({ type: 'image', image })).status).toBe(200);
}, 60_000);
