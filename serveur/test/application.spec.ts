import { mkdtempSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { guiderAccueil } from '../src/accueil.js';
import { AppModule } from '../src/app.module.js';
import { configurer } from '../src/configurer.js';

const place = { x: 5, y: 10, l: 90, h: 30, rotation: 0 };
const commun = { places: { portrait: place, paysage: place }, opacite: 100, arrondi: 0 };
const texte = (texte: string, reste = {}) => ({
  ...commun,
  id: 't1',
  type: 'texte',
  texte,
  couleur: '#ffffff',
  fond: null,
  police: 'inter',
  gras: true,
  italique: false,
  alignement: 'centre',
  vertical: 'milieu',
  tailles: null,
  ...reste,
});
const image = (adresse: string) => ({
  ...commun,
  id: 'i1',
  type: 'image',
  image: adresse,
  ajustement: 'entiere',
});
const forme = { ...commun, id: 'f1', type: 'forme', forme: 'ellipse', couleur: '#ffcc00' };
const affiche = (...zones: unknown[]) => ({ couleur: '#112233', zones });
const SAISIE = affiche(texte('-20 %'));

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
const AUTRE = '00000000-0000-4000-8000-000000000000'; // une autre entreprise
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);

let app: NestExpressApplication;
let base: string;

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

let cookie: string;
let cle: string;
let affichage: string;

const valider = (corps: unknown, type = 'application/json') =>
  fetch(`${base}/api/affichages/${affichage}/contenu`, {
    method: 'POST',
    headers: { 'Content-Type': type, Cookie: cookie },
    body: JSON.stringify(corps),
  });

const televerser = (octets: Buffer, type: string) =>
  fetch(`${base}/api/images`, {
    method: 'POST',
    headers: { 'Content-Type': type, Cookie: cookie },
    body: new Uint8Array(octets),
  });

async function* ecouter(role: string) {
  const reponse = await fetch(`${base}/api/direct?role=${role}&cle=${cle}`, {
    headers: { Cookie: cookie },
  });
  let texte = '';
  for await (const morceau of reponse.body!.pipeThrough(new TextDecoderStream())) {
    texte += morceau;
    let fin: number;
    while ((fin = texte.indexOf('\n\n')) >= 0) {
      const bloc = texte.slice(0, fin);
      texte = texte.slice(fin + 2);
      const type = /^event: (.*)$/m.exec(bloc)?.[1];
      const data = /^data: (.*)$/m.exec(bloc)?.[1];
      if (type && data) yield { type, data: JSON.parse(data) };
    }
  }
}
// Un écran reçoit son contenu ; la gestion, la liste des affichages au départ,
// puis { affichage, contenu } à chaque changement.
async function prochainContenu(flux: ReturnType<typeof ecouter>) {
  for (;;) {
    const { value } = await flux.next();
    if (value!.type === 'contenu') return value!.data.contenu ?? value!.data;
    if (value!.type === 'affichages') return value!.data[0].contenu;
  }
}

beforeAll(async () => {
  process.env.DOSSIER_DONNEES = mkdtempSync(join(tmpdir(), 'affichage-'));
  await lancer();
  const reponse = await fetch(`${base}/api/inscription`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      entreprise: 'Boulangerie',
      nom: 'Ana',
      email: 'ana@exemple.fr',
      motDePasse: 'trois petits pains',
    }),
  });
  cookie = reponse.headers.get('set-cookie')!.split(';')[0];
  affichage = (await ecouter('gestion').next()).value!.data[0].id;
  const lien = `${base}/api/affichages/${affichage}/lien`;
  cle = (await (await fetch(lien, { headers: { Cookie: cookie } })).json()).cle;
}, 60_000);
afterAll(() => app.close());

it('envoie le contenu validé à tous les écrans et aux autres utilisateurs', async () => {
  const flux = [ecouter('ecran'), ecouter('ecran'), ecouter('gestion')];
  for (const f of flux) await prochainContenu(f);
  const envoyee = affiche(
    forme,
    texte(`Promo ${Date.now()}`, { tailles: { portrait: 80, paysage: 120 } }),
  );
  const reponse = await (await valider(envoyee)).json();
  expect(reponse.ecrans).toBe(2);
  for (const f of flux) expect(await prochainContenu(f)).toMatchObject(envoyee);
});

it("ne compte plus un écran qui s'est déconnecté", async () => {
  const flux = ecouter('ecran');
  await prochainContenu(flux);
  await flux.return(undefined);
  await vi.waitFor(async () => expect((await (await valider(SAISIE)).json()).ecrans).toBe(2));
});

it.each([
  [JPEG, 'image/jpeg', 'jpg'],
  [PNG, 'image/png', 'png'],
])("enregistre l'image puis l'affiche : %#", async (octets, type, extension) => {
  const { image: adresse } = await (await televerser(octets, type)).json();
  expect(adresse).toMatch(new RegExp(`^/images/[a-f0-9-]{36}/[a-f0-9]{64}\\.${extension}$`));
  expect((await fetch(base + adresse)).headers.get('content-type')).toBe(type);
  const reponse = await (await valider(affiche(image(adresse)))).json();
  expect(reponse.contenu.zones[0].image).toBe(adresse);
});

it.each([
  [Buffer.from('<svg onload="alert(1)">'), 'image/png'],
  [Buffer.from('{}'), 'application/json'],
  [JPEG, 'text/html'],
])("refuse un fichier qui n'est pas une image : %#", async (octets, type) => {
  expect((await televerser(octets, type)).status).toBe(400);
});

const tropLoin = { portrait: place, paysage: { ...place, x: 500 } };
it.each([
  [affiche(), 'Ajoutez au moins un texte, une image ou une zone.'],
  [affiche(texte('a'.repeat(1001))), 'Texte : 1000 caractères au maximum.'],
  [affiche(texte('a', { texte: 12 })), /^Texte/],
  [affiche(texte('a', { couleur: 'red' })), 'Couleur incorrecte.'],
  [affiche(texte('a', { fond: 'url(x)' })), 'Couleur incorrecte.'],
  [affiche(texte('a', { police: 'autre' })), 'Réglage de zone incorrect.'],
  [affiche(texte('a', { tailles: { portrait: 80 } })), 'Taille du texte incorrecte.'],
  [affiche(texte('a', { places: tropLoin })), "Place d'une zone incorrecte."],
  [affiche(texte('a', { places: { portrait: place } })), "Place d'une zone incorrecte."],
  [affiche(texte('a', { places: 'haut' })), "Place d'une zone incorrecte."],
  [affiche(texte('a'), texte('b')), 'Zones incorrectes.'],
  [affiche({ ...forme, type: 'script' }), 'Type de zone inconnu.'],
  [affiche(image('https://exemple.fr/a.jpg')), 'Image incorrecte.'],
  [affiche(image('/images/../base/PG_VERSION')), 'Image incorrecte.'],
  [affiche(image(`/images/${'a'.repeat(64)}.jpg`)), /n'existe plus/],
  [affiche(image(`/images/${AUTRE}/${'a'.repeat(64)}.jpg`)), 'Image incorrecte.'],
  [affiche(null), /./],
  [{ ...SAISIE, couleur: '#123' }, 'Couleur incorrecte.'],
  [{ couleur: '#112233', zones: 'x' }, /./],
  [null, /./],
])('refuse une saisie incorrecte : %#', async (corps, message) => {
  const reponse = await valider(corps);
  expect(reponse.status).toBe(400);
  expect((await reponse.json()).message).toEqual(expect.stringMatching(message));
});

it("refuse un envoi qui n'est pas du JSON", async () => {
  expect((await valider(SAISIE, 'text/plain')).status).toBe(400);
});

it.each(['/package.json', '/donnees/base/PG_VERSION', '/images/..%2fbase%2fPG_VERSION'])(
  'ne donne pas accès aux fichiers du serveur : %s',
  async (chemin) => {
    const reponse = await fetch(base + chemin);
    // Une adresse inconnue peut ouvrir la page de gestion, jamais le fichier lui-même.
    const page = reponse.headers.get('content-type')?.startsWith('text/html');
    expect(reponse.status >= 400 || page).toBe(true);
  },
);

it('conserve le contenu après un redémarrage', async () => {
  await valider(affiche(texte('Conservé')));
  await app.close();
  await lancer();
  expect((await prochainContenu(ecouter('ecran'))).zones[0].texte).toBe('Conservé');
}, 60_000);

it.each([
  { adresseAngular: 'http://localhost:4201', statut: 302 },
  { adresseAngular: undefined, statut: 503 },
])('guide vers la bonne page quand la page de saisie manque : %j', async (cas) => {
  const module = await Test.createTestingModule({}).compile();
  const vide = module.createNestApplication<NestExpressApplication>();
  guiderAccueil(vide, { adresseAngular: cas.adresseAngular, gestion: '/dossier-absent' });
  await vide.listen(0, '127.0.0.1');
  const { port } = vide.getHttpServer().address() as AddressInfo;
  const reponse = await fetch(`http://127.0.0.1:${port}/`, { redirect: 'manual' });
  expect(reponse.status).toBe(cas.statut);
  expect(reponse.headers.get('location')).toBe(cas.adresseAngular ?? null);
  await vide.close();
});
