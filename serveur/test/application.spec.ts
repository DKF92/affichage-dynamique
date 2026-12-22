import { mkdtempSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { guiderAccueil } from '../src/accueil.js';
import { AppModule } from '../src/app.module.js';
import { configurer } from '../src/configurer.js';

const SAISIE = {
  titre: '-20 %',
  message: 'Samedi',
  couleur: '#112233',
  image: null,
  positions: {},
};
const JPEG = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString('base64');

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

const valider = (corps: unknown, type = 'application/json') =>
  fetch(`${base}/api/contenu`, {
    method: 'POST',
    headers: { 'Content-Type': type, Cookie: cookie },
    body: JSON.stringify(corps),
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
async function prochainContenu(flux: ReturnType<typeof ecouter>) {
  for (;;) {
    const { value } = await flux.next();
    if (value!.type === 'contenu') return value!.data;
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
  cle = (await (await fetch(`${base}/api/ecrans`, { headers: { Cookie: cookie } })).json()).cle;
}, 60_000);
afterAll(() => app.close());

it('envoie le contenu validé à tous les écrans et aux autres utilisateurs', async () => {
  const flux = [ecouter('ecran'), ecouter('ecran'), ecouter('gestion')];
  for (const f of flux) await prochainContenu(f);
  const titre = `Promo ${Date.now()}`;
  const positions = { portrait: { x: 10, y: 20 }, paysage: null };
  const reponse = await (await valider({ ...SAISIE, titre: `  ${titre} `, positions })).json();
  expect(reponse.ecrans).toBe(2);
  for (const f of flux) expect(await prochainContenu(f)).toMatchObject({ titre, positions });
});

it("ne compte plus un écran qui s'est déconnecté", async () => {
  const flux = ecouter('ecran');
  await prochainContenu(flux);
  await flux.return(undefined);
  await vi.waitFor(async () => expect((await (await valider(SAISIE)).json()).ecrans).toBe(2));
});

it("enregistre l'image et permet de la réutiliser", async () => {
  const { contenu } = await (await valider({ ...SAISIE, image: JPEG })).json();
  expect(contenu.image).toMatch(/^\/images\/[a-f0-9-]{36}\/[a-f0-9]{64}\.jpg$/);
  expect((await fetch(base + contenu.image)).status).toBe(200);
  expect((await valider({ ...SAISIE, image: contenu.image })).status).toBe(200);
});

it.each([
  [{ ...SAISIE, titre: ' ', message: '' }, 'Écrivez un texte ou choisissez une image.'],
  [{ ...SAISIE, titre: 'a'.repeat(81) }, 'Titre : 80 caractères au maximum.'],
  [{ ...SAISIE, titre: 12 }, /^Titre/],
  [{ ...SAISIE, couleur: 'red' }, 'Couleur incorrecte.'],
  [{ ...SAISIE, couleur: '#123' }, 'Couleur incorrecte.'],
  [{ ...SAISIE, image: 'https://exemple.fr/a.jpg' }, 'Image incorrecte.'],
  [{ ...SAISIE, positions: { portrait: { x: 200, y: 0 } } }, 'Position du texte incorrecte.'],
  [{ ...SAISIE, positions: { portrait: 'haut' } }, 'Position du texte incorrecte.'],
  [null, /./],
])('refuse une saisie incorrecte : %j', async (corps, message) => {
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
    // Une adresse inconnue peut donner la page de gestion, jamais le fichier demandé.
    if (reponse.ok) expect(await reponse.text()).toContain('<app-root>');
    else expect(reponse.status).toBeGreaterThanOrEqual(400);
  },
);

it('conserve le contenu après un redémarrage', async () => {
  await valider({ ...SAISIE, titre: 'Conservé' });
  await app.close();
  await lancer();
  expect((await prochainContenu(ecouter('ecran'))).titre).toBe('Conservé');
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
