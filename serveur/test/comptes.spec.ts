import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { AppModule } from '../src/app.module.js';
import { CHEMINS } from '../src/chemins.js';
import { configurer } from '../src/configurer.js';
import { adressesReseau } from '../src/reseau/adresses.js';

const MDP = 'une vitrine bien rangée';
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
const place = { x: 5, y: 10, l: 90, h: 30, rotation: 0 };
const commun = { id: 'z1', places: { portrait: place, paysage: place }, opacite: 100, arrondi: 0 };
const afficheImage = (image: string) => ({
  couleur: '#112233',
  zones: [{ ...commun, type: 'image', image, ajustement: 'entiere' }],
});
const affiche = (texte: string) => ({
  couleur: '#112233',
  zones: [
    {
      ...commun,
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
    },
  ],
});
const SAISIE = affiche('Promo');

let app: NestExpressApplication;
let port: number;

// Un navigateur : garde son cookie d'une demande à l'autre.
class Navigateur {
  cookie = '';
  constructor(readonly hote = '127.0.0.1') {}

  async demander(methode: string, chemin: string, corps?: unknown, entetes = {}) {
    const reponse = await fetch(`http://${this.hote}:${port}/api/${chemin}`, {
      method: methode,
      headers: { 'Content-Type': 'application/json', Cookie: this.cookie, ...entetes },
      body:
        corps === undefined || corps instanceof Uint8Array
          ? (corps as Uint8Array<ArrayBuffer>)
          : JSON.stringify(corps),
    });
    const recu = reponse.headers.get('set-cookie');
    if (recu) this.cookie = recu.split(';')[0];
    const texte = await reponse.text();
    return { statut: reponse.status, corps: texte ? JSON.parse(texte) : null, cookie: recu };
  }
  get = (chemin: string) => this.demander('GET', chemin);
  post = (chemin: string, corps: unknown = {}) => this.demander('POST', chemin, corps);

  televerser = (image: Uint8Array) =>
    this.demander('POST', 'images', image, { 'Content-Type': 'image/jpeg' });

  inscrire = (entreprise: string, email: string) =>
    this.post('inscription', { entreprise, nom: 'Admin', email, motDePasse: MDP });
  connecter = (email: string, motDePasse = MDP) => this.post('connexion', { email, motDePasse });

  // Événements reçus en direct, jusqu'à la fermeture par le serveur.
  async *direct(parametres: string) {
    const reponse = await fetch(`http://${this.hote}:${port}/api/direct?${parametres}`, {
      headers: { Cookie: this.cookie },
    });
    if (!reponse.ok) throw new Error(String(reponse.status));
    let texte = '';
    for await (const morceau of reponse.body!.pipeThrough(new TextDecoderStream())) {
      texte += morceau;
      let fin: number;
      while ((fin = texte.indexOf('\n\n')) >= 0) {
        const type = /^event: (.*)$/m.exec(texte.slice(0, fin))?.[1];
        const data = /^data: (.*)$/m.exec(texte.slice(0, fin))?.[1];
        texte = texte.slice(fin + 2);
        if (type && data) yield { type, data: JSON.parse(data) };
      }
    }
  }
}
type Flux = ReturnType<Navigateur['direct']>;
async function prochain(flux: Flux, type: string) {
  for (;;) {
    const { value, done } = await flux.next();
    if (done) return null;
    if (value.type === type) return value.data;
  }
}
async function inviter(admin: Navigateur, role: string, email: string) {
  const { corps } = await admin.post('equipe', { nom: email.split('@')[0], email, role });
  const jeton = corps.lien.split('#')[1];
  const invite = new Navigateur();
  await invite.post('lien/mot-de-passe', { jeton, motDePasse: MDP });
  const { corps: session } = await invite.get('session');
  return { invite, jeton, id: session.moi.id as string };
}

async function lancer() {
  const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = module.createNestApplication<NestExpressApplication>({
    forceCloseConnections: true,
    bodyParser: false,
  });
  configurer(app);
  await app.listen(0);
  port = (app.getHttpServer().address() as AddressInfo).port;
}

// Base telle que la laissait la version sans comptes, avec un contenu affiché.
async function preparerAncienneBase() {
  const dossier = mkdtempSync(join(tmpdir(), 'affichage-'));
  const migrations = join(dossier, 'migrations');
  cpSync(CHEMINS.migrations, migrations, { recursive: true });
  const fichier = join(migrations, 'meta/_journal.json');
  const journal = JSON.parse(readFileSync(fichier, 'utf8'));
  journal.entries.length = 1;
  writeFileSync(fichier, JSON.stringify(journal));
  const client = await PGlite.create(join(dossier, 'base'));
  await migrate(drizzle(client), { migrationsFolder: migrations });
  await client.query(
    `INSERT INTO contenus (titre, message, couleur, positions)
     VALUES ('Avant les comptes', '', '#112233', '{"portrait":null,"paysage":null}')`,
  );
  await client.close();
  return dossier;
}

const boulangerie = new Navigateur();
const fleuriste = new Navigateur();

beforeAll(async () => {
  process.env.DOSSIER_DONNEES = await preparerAncienneBase();
  await lancer();
}, 60_000);
afterAll(() => app.close());

describe('Première installation', () => {
  it('garde le contenu des écrans déjà installés, même avant le premier compte', async () => {
    const ecran = new Navigateur().direct('role=ecran');
    expect((await prochain(ecran, 'contenu')).zones[0].texte).toBe('Avant les comptes');
  });

  it("n'accepte le premier compte que depuis l'ordinateur du serveur", async () => {
    const [ip] = adressesReseau();
    if (ip) {
      const voisin = new Navigateur(ip);
      expect((await voisin.get('session')).corps.inscription).toBe(false);
      expect((await voisin.inscrire('Pirate', 'pirate@exemple.fr')).statut).toBe(403);
    }
    expect((await boulangerie.inscrire('Boulangerie', 'ana@exemple.fr')).statut).toBe(204);
    const { moi } = (await boulangerie.get('session')).corps;
    expect(moi).toMatchObject({ entreprise: 'Boulangerie', role: 'administrateur' });
    const gestion = boulangerie.direct('role=gestion');
    expect((await prochain(gestion, 'contenu')).zones[0].texte).toBe('Avant les comptes');
  });

  it('ferme ensuite les inscriptions, sauf réglage contraire', async () => {
    expect((await fleuriste.inscrire('Fleuriste', 'zoe@exemple.fr')).statut).toBe(403);
    process.env.INSCRIPTIONS = 'ouvertes';
    expect((await fleuriste.inscrire('Fleuriste', 'ANA@exemple.fr ')).statut).toBe(409);
    expect((await fleuriste.inscrire('Fleuriste', 'zoe@exemple.fr')).statut).toBe(204);
    delete process.env.INSCRIPTIONS;
  });
});

describe('Séparation des entreprises', () => {
  it("n'envoie un contenu qu'aux écrans et aux personnes de l'entreprise", async () => {
    const { cle } = (await fleuriste.get('ecrans')).corps;
    const flux = {
      ancien: new Navigateur().direct('role=ecran'),
      boulangerie: boulangerie.direct('role=gestion'),
      ecranFleuriste: new Navigateur().direct(`role=ecran&cle=${cle}`),
    };
    expect((await prochain(flux.ecranFleuriste, 'contenu')).zones[0].texte).toBe('Bienvenue');
    await prochain(flux.ancien, 'contenu');
    await prochain(flux.boulangerie, 'contenu');

    const { corps } = await fleuriste.post('contenu', affiche('Roses'));
    expect(corps.ecrans).toBe(1);
    await boulangerie.post('contenu', affiche('Pains'));
    expect((await prochain(flux.ecranFleuriste, 'contenu')).zones[0].texte).toBe('Roses');
    // Le premier contenu reçu ensuite est le leur, pas celui du fleuriste.
    expect((await prochain(flux.ancien, 'contenu')).zones[0].texte).toBe('Pains');
    expect((await prochain(flux.boulangerie, 'contenu')).zones[0].texte).toBe('Pains');
  });

  it("ne laisse ni voir ni modifier l'équipe, le journal ou les images d'une autre", async () => {
    const { id } = await inviter(boulangerie, 'editeur', 'luc@exemple.fr');
    expect((await fleuriste.get('equipe')).corps).toHaveLength(1);
    expect(JSON.stringify((await fleuriste.get('journal')).corps)).not.toContain('luc');
    for (const [methode, chemin, corps] of [
      ['PATCH', `equipe/${id}`, { role: 'lecteur' }],
      ['DELETE', `equipe/${id}`, undefined],
      ['POST', `equipe/${id}/lien`, {}],
    ] as const) {
      expect((await fleuriste.demander(methode, chemin, corps)).statut).toBe(404);
    }
    const { image } = (await boulangerie.televerser(JPEG)).corps;
    expect((await fleuriste.post('contenu', afficheImage(image))).statut).toBe(400);
    expect((await boulangerie.post('contenu', afficheImage(image))).statut).toBe(200);
  });
});

describe('Droits', () => {
  it("n'accepte une image que d'une personne autorisée à publier", async () => {
    expect((await new Navigateur().televerser(JPEG)).statut).toBe(401);
    const { invite } = await inviter(boulangerie, 'lecteur', 'image@exemple.fr');
    expect((await invite.televerser(JPEG)).statut).toBe(403);
  });

  it.each([
    ['lecteur', { contenu: 403, ecrans: 403, equipe: 403, cle: 403 }],
    ['editeur', { contenu: 200, ecrans: 200, equipe: 403, cle: 403 }],
  ])('limite le rôle %s', async (role, attendu) => {
    const { invite } = await inviter(boulangerie, role, `${role}@exemple.fr`);
    expect({
      contenu: (await invite.post('contenu', SAISIE)).statut,
      ecrans: (await invite.get('ecrans')).statut,
      equipe: (await invite.get('equipe')).statut,
      cle: (await invite.post('ecrans/nouvelle-cle')).statut,
    }).toEqual(attendu);
  });

  it.each([
    ['GET', 'equipe'],
    ['GET', 'journal'],
    ['GET', 'ecrans'],
    ['POST', 'contenu'],
    ['PATCH', 'compte'],
    ['PATCH', 'entreprise'],
    ['GET', 'direct?role=gestion'],
  ])('exige une connexion : %s %s', async (methode, chemin) => {
    const corps = methode === 'GET' ? undefined : {};
    expect((await new Navigateur().demander(methode, chemin, corps)).statut).toBe(401);
  });

  it("coupe tout de suite l'accès d'une personne retirée", async () => {
    const { invite, id } = await inviter(boulangerie, 'editeur', 'parti@exemple.fr');
    const flux = invite.direct('role=gestion');
    await prochain(flux, 'contenu');
    expect((await boulangerie.demander('DELETE', `equipe/${id}`)).statut).toBe(204);
    expect(await prochain(flux, 'jamais')).toBeNull(); // liaison fermée par le serveur
    expect((await invite.post('contenu', SAISIE)).statut).toBe(401);
    expect((await invite.connecter('parti@exemple.fr')).statut).toBe(401);
  });

  it('garde toujours un administrateur', async () => {
    const { moi } = (await boulangerie.get('session')).corps;
    const { invite, id } = await inviter(boulangerie, 'administrateur', 'bis@exemple.fr');
    expect((await boulangerie.demander('DELETE', `equipe/${moi.id}`)).statut).toBe(400);
    const croises = await Promise.all([
      boulangerie.demander('PATCH', `equipe/${id}`, { role: 'lecteur' }),
      invite.demander('PATCH', `equipe/${moi.id}`, { role: 'lecteur' }),
    ]);
    expect(croises.map((r) => r.statut).sort()).toEqual([204, 403]);
    // Remet Ana administratrice si c'est elle qui a perdu.
    await invite.demander('PATCH', `equipe/${moi.id}`, { role: 'administrateur' });
  });
});

describe('Connexion', () => {
  it('protège le cookie et le rend inutile après la déconnexion', async () => {
    const navigateur = new Navigateur();
    const { cookie } = await navigateur.connecter(' Ana@Exemple.fr');
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
    const vole = new Navigateur();
    vole.cookie = navigateur.cookie;
    expect((await vole.get('session')).corps.moi.nom).toBe('Admin');
    await navigateur.post('deconnexion');
    expect((await vole.get('session')).corps.moi).toBeNull();
  });

  it('donne la même réponse pour une adresse inconnue et un mauvais mot de passe', async () => {
    const inconnue = await new Navigateur().connecter('personne@exemple.fr');
    const mauvais = await new Navigateur().connecter('zoe@exemple.fr', 'rien à voir ici');
    expect(inconnue).toEqual(mauvais);
    expect(inconnue.statut).toBe(401);
  });

  it('bloque les essais répétés', async () => {
    const essais = await Promise.all(
      Array.from({ length: 10 }, () => new Navigateur().connecter('cible@exemple.fr')),
    );
    expect(essais.filter((e) => e.statut === 429)).toHaveLength(2);
  }, 30_000);

  it('refuse une demande envoyée par un autre site', async () => {
    for (const entetes of [
      { Origin: 'https://pirate.example' },
      { Origin: 'null' },
      { 'Sec-Fetch-Site': 'cross-site' },
    ]) {
      const { statut } = await boulangerie.demander('POST', 'contenu', SAISIE, entetes);
      expect(statut).toBe(403);
    }
    const meme = { Origin: `http://127.0.0.1:${port}` };
    expect((await boulangerie.demander('POST', 'contenu', SAISIE, meme)).statut).toBe(200);
  });

  it("refuse les gros envois d'une personne non connectée", async () => {
    const { statut } = await new Navigateur().post('connexion', { email: 'a'.repeat(50_000) });
    expect(statut).toBe(413);
  });

  it('accepte un mot de passe court, mais pas vide', async () => {
    const changer = async (actuel: string, nouveau: string) =>
      (await fleuriste.post('compte/mot-de-passe', { actuel, nouveau })).statut;
    expect(await changer(MDP, '')).toBe(400);
    expect(await changer(MDP, 'a')).toBe(204);
    expect(await changer('a', MDP)).toBe(204);
  });

  it('ne garde aucun secret lisible dans les réponses', async () => {
    const { corps } = await boulangerie.get('equipe');
    expect(JSON.stringify(corps)).not.toMatch(/scrypt|motDePasse|empreinte/);
  });
});

describe('Liens et compte', () => {
  it("n'accepte un lien qu'une seule fois", async () => {
    const { jeton } = await inviter(boulangerie, 'lecteur', 'unique@exemple.fr');
    const { statut } = await new Navigateur().post('lien/mot-de-passe', { jeton, motDePasse: MDP });
    expect(statut).toBe(410);
  });

  it('permet de retrouver un compte, et ferme ses anciennes connexions', async () => {
    const { invite, id } = await inviter(boulangerie, 'editeur', 'oubli@exemple.fr');
    const { corps } = await boulangerie.post(`equipe/${id}/lien`);
    const jeton = corps.lien.split('#')[1];
    const autre = new Navigateur();
    expect((await autre.post('lien', { jeton })).corps).toEqual({
      nom: 'oubli',
      email: 'oubli@exemple.fr',
      entreprise: 'Boulangerie',
      invitation: false,
    });
    const motDePasse = 'encore une autre phrase';
    expect((await autre.post('lien/mot-de-passe', { jeton, motDePasse })).statut).toBe(204);
    expect((await invite.get('session')).corps.moi).toBeNull();
    expect((await invite.connecter('oubli@exemple.fr')).statut).toBe(401);
    expect((await invite.connecter('oubli@exemple.fr', motDePasse)).statut).toBe(204);
  });

  it("demande le mot de passe pour changer d'adresse e-mail", async () => {
    const compte = { nom: 'Zoé', email: 'zoe.fleurs@exemple.fr' };
    expect((await fleuriste.demander('PATCH', 'compte', compte)).statut).toBe(400);
    const avec = { ...compte, motDePasse: MDP };
    expect((await fleuriste.demander('PATCH', 'compte', avec)).statut).toBe(204);
    expect((await fleuriste.get('session')).corps.moi).toMatchObject(compte);
  });
});

it("annonce d'abord à chaque écran la page installée, même s'il n'est pas relié", async () => {
  const { cle } = (await fleuriste.get('ecrans')).corps;
  for (const parametres of [`role=ecran&cle=${cle}`, 'role=ecran&cle=000000000000']) {
    const { value } = await new Navigateur().direct(parametres).next();
    expect(value).toEqual({ type: 'programme', data: { numero: expect.any(String) } });
  }
});

it('ne montre plus rien aux écrans après un changement de clé, en le leur disant', async () => {
  const { cle } = (await boulangerie.get('ecrans')).corps;
  const [avecCle, sansCle] = [`role=ecran&cle=${cle}`, 'role=ecran'];
  const flux = new Navigateur().direct(avecCle);
  await prochain(flux, 'contenu');
  expect((await boulangerie.post('ecrans/nouvelle-cle')).statut).toBe(204);
  expect(await prochain(flux, 'jamais')).toBeNull();
  for (const parametres of [avecCle, sansCle]) {
    expect(await prochain(new Navigateur().direct(parametres), 'non-relie')).toEqual({});
  }
  const nouvelle = (await boulangerie.get('ecrans')).corps.cle;
  expect(nouvelle).not.toBe(cle);
  const relie = new Navigateur().direct(`role=ecran&cle=${nouvelle}`);
  expect(await prochain(relie, 'contenu')).toMatchObject(SAISIE);
});
