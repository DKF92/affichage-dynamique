import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import sharp from 'sharp';
import { AppModule } from '../src/app.module.js';
import { CHEMINS } from '../src/chemins.js';
import { configurer } from '../src/configurer.js';
import { adressesReseau } from '../src/reseau/adresses.js';

const MDP = 'une vitrine bien rangée';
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
const IMAGE = new Uint8Array(
  await sharp({ create: { width: 8, height: 6, channels: 3, background: 'red' } })
    .png()
    .toBuffer(),
);
const AUTRE = '00000000-0000-4000-8000-000000000000';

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

  // Les affichages de l'entreprise, tels qu'ils arrivent dans la page de gestion.
  async affichages(): Promise<{ id: string; nom: string; contenu: any }[]> {
    const flux = this.direct('role=gestion');
    const liste = await prochain(flux, 'affichages');
    await flux.return(undefined);
    return liste;
  }
  // Agit sur le premier affichage, ou sur celui indiqué.
  async valider(saisie: unknown, id?: string, entetes = {}) {
    id ??= (await this.affichages())[0].id;
    return this.demander('POST', `affichages/${id}/contenu`, saisie, entetes);
  }
  async lien(id?: string) {
    id ??= (await this.affichages())[0].id;
    return this.get(`affichages/${id}/lien`);
  }

  // Dépose un fichier dans la médiathèque et attend qu'il soit converti.
  async deposer(nom: string, octets: Uint8Array) {
    const type = { 'Content-Type': 'application/octet-stream' };
    const { statut, corps } = await this.demander('POST', `medias?nom=${nom}`, octets, type);
    if (statut !== 201) return { statut, corps };
    const media = await vi.waitFor(
      async () => {
        const trouve = (await this.get('medias')).corps.find((m: any) => m.id === corps.id);
        expect(['pret', 'echec']).toContain(trouve.etat);
        return trouve;
      },
      { timeout: 20_000, interval: 50 },
    );
    return { statut, corps: media };
  }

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
    expect((await prochain(gestion, 'affichages'))[0].contenu.zones[0].texte).toBe(
      'Avant les comptes',
    );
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
    const { cle } = (await fleuriste.lien()).corps;
    const flux = {
      ancien: new Navigateur().direct('role=ecran'),
      boulangerie: boulangerie.direct('role=gestion'),
      ecranFleuriste: new Navigateur().direct(`role=ecran&cle=${cle}`),
    };
    expect((await prochain(flux.ecranFleuriste, 'contenu')).zones[0].texte).toBe('Bienvenue');
    await prochain(flux.ancien, 'contenu');
    await prochain(flux.boulangerie, 'affichages');

    const { corps } = await fleuriste.valider(affiche('Roses'));
    expect(corps.ecrans).toBe(1);
    await boulangerie.valider(affiche('Pains'));
    expect((await prochain(flux.ecranFleuriste, 'contenu')).zones[0].texte).toBe('Roses');
    // Le premier contenu reçu ensuite est le leur, pas celui du fleuriste.
    expect((await prochain(flux.ancien, 'contenu')).zones[0].texte).toBe('Pains');
    expect((await prochain(flux.boulangerie, 'contenu')).contenu.zones[0].texte).toBe('Pains');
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
    const { id: media, adresse: image } = (await boulangerie.deposer('a.png', IMAGE)).corps;
    expect((await fleuriste.get('medias')).corps).toEqual([]);
    expect((await fleuriste.demander('DELETE', `medias/${media}`)).statut).toBe(404);
    expect((await fleuriste.valider(afficheImage(image))).statut).toBe(400);
    expect((await boulangerie.valider(afficheImage(image))).statut).toBe(200);
  });
});

describe('Droits', () => {
  it("n'accepte une image que d'une personne autorisée à publier", async () => {
    expect((await new Navigateur().deposer('a.png', IMAGE)).statut).toBe(401);
    const { invite } = await inviter(boulangerie, 'lecteur', 'image@exemple.fr');
    expect((await invite.deposer('a.png', IMAGE)).statut).toBe(403);
    expect((await invite.get('medias')).statut).toBe(403);
  });

  it.each([
    [
      'lecteur',
      {
        contenu: 403,
        creer: 403,
        renommer: 403,
        supprimer: 403,
        ecrans: 403,
        equipe: 403,
        cle: 403,
      },
    ],
    [
      'editeur',
      {
        contenu: 200,
        creer: 201,
        renommer: 204,
        supprimer: 204,
        ecrans: 200,
        equipe: 403,
        cle: 403,
      },
    ],
  ])('limite le rôle %s', async (role, attendu) => {
    const { invite } = await inviter(boulangerie, role, `${role}@exemple.fr`);
    const [{ id }] = await boulangerie.affichages();
    const essai = (await boulangerie.post('affichages', { nom: 'À supprimer' })).corps.id;
    expect({
      contenu: (await invite.valider(SAISIE)).statut,
      creer: (await invite.post('affichages', { nom: 'Essai' })).statut,
      renommer: (await invite.demander('PATCH', `affichages/${id}`, { nom: 'Caisse' })).statut,
      supprimer: (await invite.demander('DELETE', `affichages/${essai}`)).statut,
      ecrans: (await invite.lien()).statut,
      equipe: (await invite.get('equipe')).statut,
      cle: (await invite.post(`affichages/${id}/nouveau-lien`)).statut,
    }).toEqual(attendu);
  });

  it.each([
    ['GET', 'equipe'],
    ['GET', 'journal'],
    ['POST', 'affichages'],
    ['PATCH', `affichages/${AUTRE}`],
    ['DELETE', `affichages/${AUTRE}`],
    ['GET', `affichages/${AUTRE}/lien`],
    ['POST', `affichages/${AUTRE}/nouveau-lien`],
    ['POST', `affichages/${AUTRE}/contenu`],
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
    await prochain(flux, 'affichages');
    expect((await boulangerie.demander('DELETE', `equipe/${id}`)).statut).toBe(204);
    expect(await prochain(flux, 'jamais')).toBeNull(); // liaison fermée par le serveur
    expect((await invite.valider(SAISIE, AUTRE)).statut).toBe(401);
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
      const { statut } = await boulangerie.valider(SAISIE, undefined, entetes);
      expect(statut).toBe(403);
    }
    const meme = { Origin: `http://127.0.0.1:${port}` };
    expect((await boulangerie.valider(SAISIE, undefined, meme)).statut).toBe(200);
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

describe('Plusieurs affichages', () => {
  it("n'envoie un contenu qu'aux écrans de son affichage", async () => {
    const [caisse] = await boulangerie.affichages();
    const { corps: vitrine } = await boulangerie.post('affichages', { nom: ' Vitrine  rue ' });
    const cles = await Promise.all(
      [caisse, vitrine].map(async ({ id }) => (await boulangerie.lien(id)).corps.cle),
    );
    expect(cles[0]).not.toBe(cles[1]);
    const [ecranCaisse, ecranVitrine] = cles.map((cle) =>
      new Navigateur().direct(`role=ecran&cle=${cle}`),
    );
    await prochain(ecranCaisse, 'contenu');
    expect((await prochain(ecranVitrine, 'contenu')).zones[0].texte).toBe('Bienvenue');

    const { corps } = await boulangerie.valider(affiche('Croissants'), vitrine.id);
    expect(corps.ecrans).toBe(1);
    await boulangerie.valider(affiche('Merci'), caisse.id);
    expect((await prochain(ecranVitrine, 'contenu')).zones[0].texte).toBe('Croissants');
    // Le premier contenu reçu ensuite à la caisse est le sien, pas celui de la vitrine.
    expect((await prochain(ecranCaisse, 'contenu')).zones[0].texte).toBe('Merci');
    expect((await boulangerie.affichages()).at(-1)).toMatchObject({ nom: 'Vitrine rue' });
  });

  it('prévient les autres personnes à chaque création, changement de nom et suppression', async () => {
    const flux = boulangerie.direct('role=gestion');
    const noms = async () => (await prochain(flux, 'affichages')).map((a: any) => a.nom);
    const avant = await noms();
    const { id } = (await boulangerie.post('affichages', { nom: 'Salon' })).corps;
    expect(await noms()).toEqual([...avant, 'Salon']);
    await boulangerie.demander('PATCH', `affichages/${id}`, { nom: 'Terrasse' });
    expect(await noms()).toEqual([...avant, 'Terrasse']);
    await boulangerie.demander('DELETE', `affichages/${id}`);
    expect(await noms()).toEqual(avant);
  });

  it('duplique un contenu, puis les deux affichages vivent séparément', async () => {
    const { id: modele } = (await boulangerie.post('affichages', { nom: 'Modèle' })).corps;
    await boulangerie.valider(affiche('Commun'), modele);
    const saisie = { nom: 'Copie', copieDe: modele };
    const { id: copie } = (await boulangerie.post('affichages', saisie)).corps;
    await boulangerie.valider(affiche('Changé'), modele);
    const textes = new Map(
      (await boulangerie.affichages()).map((a) => [a.id, a.contenu.zones[0].texte]),
    );
    expect(textes.get(modele)).toBe('Changé');
    expect(textes.get(copie)).toBe('Commun');
  });

  it("arrête les écrans d'un affichage supprimé, et seulement ceux-là", async () => {
    const [caisse] = await boulangerie.affichages();
    const { id } = (await boulangerie.post('affichages', { nom: 'Éphémère' })).corps;
    const lien = `role=ecran&cle=${(await boulangerie.lien(id)).corps.cle}`;
    const ecran = new Navigateur().direct(lien);
    const ecranCaisse = new Navigateur().direct(
      `role=ecran&cle=${(await boulangerie.lien(caisse.id)).corps.cle}`,
    );
    await prochain(ecran, 'contenu');
    await prochain(ecranCaisse, 'contenu');
    expect((await boulangerie.demander('DELETE', `affichages/${id}`)).statut).toBe(204);
    expect(await prochain(ecran, 'jamais')).toBeNull();
    expect(await prochain(new Navigateur().direct(lien), 'non-relie')).toEqual({});
    expect((await boulangerie.valider(SAISIE, id)).statut).toBe(404);
    await boulangerie.valider(affiche('Toujours là'), caisse.id);
    expect((await prochain(ecranCaisse, 'contenu')).zones[0].texte).toBe('Toujours là');
  });

  it("cache les affichages d'une entreprise aux autres", async () => {
    const [{ id }] = await boulangerie.affichages();
    expect((await fleuriste.affichages()).map((a) => a.id)).not.toContain(id);
    for (const [methode, chemin, corps] of [
      ['PATCH', `affichages/${id}`, { nom: 'Pris' }],
      ['DELETE', `affichages/${id}`, undefined],
      ['GET', `affichages/${id}/lien`, undefined],
      ['POST', `affichages/${id}/nouveau-lien`, {}],
      ['POST', `affichages/${id}/contenu`, SAISIE],
      ['POST', 'affichages', { nom: 'Copie', copieDe: id }],
    ] as const) {
      expect((await fleuriste.demander(methode, chemin, corps)).statut).toBe(404);
    }
  });

  it.each([{}, { nom: '   ' }, { nom: 'a'.repeat(81) }, { nom: 'Bon', copieDe: 'x' }])(
    'refuse une création incorrecte : %j',
    async (saisie) => {
      expect((await boulangerie.post('affichages', saisie)).statut).toBe(400);
    },
  );
});

it("annonce d'abord à chaque écran la page installée, même s'il n'est pas relié", async () => {
  const { cle } = (await fleuriste.lien()).corps;
  for (const parametres of [`role=ecran&cle=${cle}`, 'role=ecran&cle=000000000000']) {
    const { value } = await new Navigateur().direct(parametres).next();
    expect(value).toEqual({ type: 'programme', data: { numero: expect.any(String) } });
  }
});

it('ne montre plus rien aux écrans après un changement de clé, en le leur disant', async () => {
  const { cle } = (await boulangerie.lien()).corps;
  const [{ id }] = await boulangerie.affichages();
  const [avecCle, sansCle] = [`role=ecran&cle=${cle}`, 'role=ecran'];
  const flux = new Navigateur().direct(avecCle);
  await prochain(flux, 'contenu');
  expect((await boulangerie.post(`affichages/${id}/nouveau-lien`)).statut).toBe(204);
  expect(await prochain(flux, 'jamais')).toBeNull();
  for (const parametres of [avecCle, sansCle]) {
    expect(await prochain(new Navigateur().direct(parametres), 'non-relie')).toEqual({});
  }
  const nouvelle = (await boulangerie.lien()).corps.cle;
  expect(nouvelle).not.toBe(cle);
  const relie = new Navigateur().direct(`role=ecran&cle=${nouvelle}`);
  expect(await prochain(relie, 'contenu')).toHaveProperty('zones');
});
