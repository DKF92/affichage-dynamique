import { randomBytes } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { configurer } from '../src/configurer.js';

const AUTRE = '00000000-0000-4000-8000-000000000000';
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

async function demander(cookie: string, methode: string, chemin: string, corps?: unknown) {
  const reponse = await fetch(`${base}/api/${chemin}`, {
    method: methode,
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: corps && JSON.stringify(corps),
  });
  const texte = await reponse.text();
  return {
    statut: reponse.status,
    corps: texte ? JSON.parse(texte) : null,
    cookie: reponse.headers.get('set-cookie')?.split(';')[0] ?? '',
  };
}

async function* ecouter(parametres: string, cookie = '') {
  const reponse = await fetch(`${base}/api/direct?${parametres}`, { headers: { Cookie: cookie } });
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
type Flux = ReturnType<typeof ecouter>;
// Prochain évènement utile de cet écran ; « fin » si le serveur a fermé la liaison.
async function suite(flux: Flux) {
  for (;;) {
    const { value, done } = await flux.next();
    if (done) return { type: 'fin', data: null };
    if (value.type !== 'programme' && value.type !== 'signal') return value;
  }
}
const nouvelleCle = () => randomBytes(32).toString('base64url');
const allumer = (cle: string) => ecouter(`role=ecran&cle=${cle}`);

async function premier(cookie: string, type: string) {
  const flux = ecouter('role=gestion', cookie);
  for await (const evenement of flux) if (evenement.type === type) return evenement.data;
}
const liste = (cookie: string) => premier(cookie, 'ecrans');
const inscrire = async (email: string) =>
  (
    await demander('', 'POST', 'inscription', {
      entreprise: email,
      nom: 'Ana',
      email,
      motDePasse: 'secret',
    })
  ).cookie;

let ana: string; // boulangerie
let bob: string; // une autre entreprise
let vitrine: string;
let caisse: string;

beforeAll(async () => {
  process.env.DOSSIER_DONNEES = mkdtempSync(join(tmpdir(), 'ecrans-'));
  process.env.INSCRIPTIONS = 'ouvertes';
  await lancer();
  ana = await inscrire('ana@exemple.fr');
  bob = await inscrire('bob@exemple.fr');
  vitrine = (await premier(ana, 'affichages'))[0].id;
  caisse = (await demander(ana, 'POST', 'affichages', { nom: 'Caisse' })).corps.id;
}, 60_000);
afterAll(async () => {
  delete process.env.INSCRIPTIONS;
  await app.close();
});

async function installer(nom: string, affichageId = vitrine) {
  const cle = nouvelleCle();
  const flux = allumer(cle);
  const { data } = await suite(flux);
  const { statut } = await demander(ana, 'POST', 'ecrans', { code: data.code, nom, affichageId });
  expect(statut).toBe(204);
  expect((await suite(flux)).type).toBe('contenu');
  const { id } = (await liste(ana)).find((e: { nom: string }) => e.nom === nom);
  return { cle, flux, id };
}

it('relie un écran avec son code, une seule fois', async () => {
  const flux = allumer(nouvelleCle());
  const { type, data } = await suite(flux);
  expect(type).toBe('installation');
  expect(data.adresse).toMatch(new RegExp(`^http://.+/ecrans/ajouter\\?code=${data.code}$`));

  // Le code recopié à la main peut être en minuscules, avec un espace.
  const code = `${data.code.slice(0, 3)} ${data.code.slice(3)}`.toLowerCase();
  const saisie = { code, nom: 'Télé', affichageId: vitrine };
  expect((await demander(ana, 'POST', 'ecrans', saisie)).statut).toBe(204);
  expect(await suite(flux)).toMatchObject({ type: 'contenu', data: { zones: expect.anything() } });
  expect((await demander(ana, 'POST', 'ecrans', saisie)).statut).toBe(404);
  expect(await liste(ana)).toMatchObject([{ nom: 'Télé', affichageId: vitrine, connecte: true }]);
  expect(await liste(bob)).toEqual([]);
});

it('ne donne ni la clé ni son empreinte à la page de gestion', async () => {
  const [ecran] = await liste(ana);
  expect(Object.keys(ecran).sort()).toEqual(['affichageId', 'connecte', 'id', 'nom', 'vuLe']);
});

it("change d'affichage sans couper la liaison, et compte l'écran au bon endroit", async () => {
  const { flux, id } = await installer('Mobile');
  const avant = (await premier(ana, 'postes'))[caisse] ?? 0;
  expect((await demander(ana, 'PATCH', `ecrans/${id}`, { affichageId: caisse })).statut).toBe(204);
  expect((await suite(flux)).type).toBe('contenu');
  expect((await premier(ana, 'postes'))[caisse]).toBe(avant + 1);
});

it('coupe un seul écran : sa clé redemande une installation, les autres continuent', async () => {
  const { cle, flux, id } = await installer('À couper');
  const voisin = await installer('Voisin');
  expect((await demander(ana, 'DELETE', `ecrans/${id}`)).statut).toBe(204);
  expect((await suite(flux)).type).toBe('fin');
  expect((await suite(allumer(cle))).type).toBe('installation');
  expect((await suite(allumer(voisin.cle))).type).toBe('contenu');
});

it("garde l'écran installé quand le lien de son affichage est remplacé", async () => {
  const { flux } = await installer('Fidèle');
  const { corps } = await demander(ana, 'GET', `affichages/${vitrine}/lien`);
  const parLien = allumer(corps.cle);
  expect((await suite(parLien)).type).toBe('contenu');
  await demander(ana, 'POST', `affichages/${vitrine}/nouveau-lien`);
  expect((await suite(parLien)).type).toBe('fin');
  // Toujours relié : il reçoit le changement suivant.
  const { id } = (await liste(ana)).find((e: { nom: string }) => e.nom === 'Fidèle');
  await demander(ana, 'PATCH', `ecrans/${id}`, { affichageId: caisse });
  expect((await suite(flux)).type).toBe('contenu');
});

it('attend un nouvel affichage quand le sien est supprimé', async () => {
  const { corps } = await demander(ana, 'POST', 'affichages', { nom: 'Éphémère' });
  const { cle, id } = await installer('Orphelin', corps.id);
  await demander(ana, 'DELETE', `affichages/${corps.id}`);
  const flux = allumer(cle);
  expect((await suite(flux)).type).toBe('sans-affichage');
  await demander(ana, 'PATCH', `ecrans/${id}`, { affichageId: caisse });
  expect((await suite(flux)).type).toBe('contenu');
});

it("protège les écrans et les affichages d'une autre entreprise", async () => {
  const { id } = await installer('Privé');
  const flux = allumer(nouvelleCle());
  const { code } = (await suite(flux)).data;
  const saisie = { code, nom: 'Volé', affichageId: vitrine };
  expect((await demander(bob, 'POST', 'ecrans', saisie)).statut).toBe(404);
  expect((await demander(bob, 'DELETE', `ecrans/${id}`)).statut).toBe(404);
  expect((await demander(bob, 'PATCH', `ecrans/${id}`, { nom: 'x' })).statut).toBe(404);
  const [sien] = await premier(bob, 'affichages');
  const vers = { affichageId: sien.id };
  expect((await demander(ana, 'PATCH', `ecrans/${id}`, vers)).statut).toBe(404);
  // Un refus n'a pas usé le code.
  expect((await demander(ana, 'POST', 'ecrans', saisie)).statut).toBe(204);
});

it('refuse un visiteur non connecté', async () => {
  expect((await demander('', 'GET', 'ecrans/adresses')).statut).toBe(401);
  const saisie = { code: 'BCDFGH', nom: 'x', affichageId: vitrine };
  expect((await demander('', 'POST', 'ecrans', saisie)).statut).toBe(401);
  expect((await demander('', 'DELETE', `ecrans/${AUTRE}`)).statut).toBe(401);
});

it('oublie le code dès que son écran est éteint', async () => {
  const flux = allumer(nouvelleCle());
  const { code } = (await suite(flux)).data;
  await flux.return(undefined);
  await vi.waitFor(async () => {
    const saisie = { code, nom: 'Parti', affichageId: vitrine };
    expect((await demander(ana, 'POST', 'ecrans', saisie)).statut).toBe(404);
  });
});

it('retrouve ses écrans après un redémarrage', async () => {
  const { cle } = await installer('Durable');
  await app.close();
  await lancer();
  expect((await suite(allumer(cle))).type).toBe('contenu');
}, 60_000);

it('limite les essais de codes', async () => {
  const saisie = { code: 'BCDFGH', nom: 'x', affichageId: vitrine };
  const statuts = [];
  for (let i = 0; i < 31; i++) statuts.push((await demander(ana, 'POST', 'ecrans', saisie)).statut);
  expect(statuts[0]).toBe(404);
  expect(statuts.at(-1)).toBe(429);
});

it("ouvre la page écran avec l'adresse courte", async () => {
  const reponse = await fetch(`${base}/tv`, { redirect: 'manual' });
  expect(reponse.status).toBe(302);
  expect(reponse.headers.get('location')).toBe('/ecran/?installer');
});
