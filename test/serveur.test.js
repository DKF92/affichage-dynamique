'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { creerServeur } = require('../serveur.js');

const SAISIE = { titre: '-20 %', message: 'Samedi', couleur: '#112233', image: null, positions: {} };
const JPEG = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString('base64');

async function lancer(t, dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'affichage-'))) {
  const serveur = creerServeur({ dossier });
  await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));
  t.after(() => { serveur.closeAllConnections(); serveur.close(); });
  const base = `http://127.0.0.1:${serveur.address().port}`;
  const valider = (corps, type = 'application/json') => fetch(`${base}/api/contenu`, {
    method: 'POST', headers: { 'Content-Type': type }, body: JSON.stringify(corps),
  });
  return { base, dossier, valider };
}

async function* evenements(base, role) {
  const reponse = await fetch(`${base}/api/direct?role=${role}`);
  let texte = '';
  for await (const morceau of reponse.body.pipeThrough(new TextDecoderStream())) {
    texte += morceau;
    let fin;
    while ((fin = texte.indexOf('\n\n')) >= 0) {
      const [, nom, donnees] = /^event: (.*)\ndata: (.*)$/.exec(texte.slice(0, fin));
      texte = texte.slice(fin + 2);
      yield { nom, donnees: JSON.parse(donnees) };
    }
  }
}
async function attendre(flux, nom) {
  for (;;) {
    const { value } = await flux.next();
    if (value.nom === nom) return value.donnees;
  }
}

test('un contenu validé arrive sur tous les écrans et chez les autres utilisateurs', async (t) => {
  const { base, valider } = await lancer(t);
  const flux = [evenements(base, 'ecran'), evenements(base, 'ecran'), evenements(base, 'gestion')];
  for (const f of flux) assert.equal((await attendre(f, 'contenu')).version, 0);
  const reponse = await (await valider(SAISIE)).json();
  assert.equal(reponse.ecrans, 2);
  for (const f of flux) assert.equal((await attendre(f, 'contenu')).titre, '-20 %');
});

test('le contenu est conservé après un redémarrage', async (t) => {
  const premier = await lancer(t);
  await premier.valider(SAISIE);
  const second = await lancer(t, premier.dossier);
  assert.equal((await attendre(evenements(second.base, 'ecran'), 'contenu')).message, 'Samedi');
});

test("l'image est enregistrée et peut être réutilisée", async (t) => {
  const { base, valider } = await lancer(t);
  const { contenu } = await (await valider({ ...SAISIE, image: JPEG })).json();
  assert.match(contenu.image, /^\/images\/[a-f0-9]{64}\.jpg$/);
  assert.equal((await fetch(base + contenu.image)).status, 200);
  assert.equal((await valider({ ...SAISIE, image: contenu.image })).status, 200);
});

test('les saisies incorrectes sont refusées', async (t) => {
  const { valider } = await lancer(t);
  const refus = [
    { ...SAISIE, titre: ' ', message: '' },
    { ...SAISIE, titre: 'a'.repeat(81) },
    { ...SAISIE, couleur: 'red' },
    { ...SAISIE, image: 'https://exemple.fr/a.jpg' },
    { ...SAISIE, positions: { portrait: { x: 200, y: 0 } } },
    null,
  ];
  for (const corps of refus) assert.equal((await valider(corps)).status, 400, JSON.stringify(corps));
  assert.equal((await valider(SAISIE, 'text/plain')).status, 415);
});

test('les fichiers du serveur ne sont pas accessibles', async (t) => {
  const { base } = await lancer(t);
  for (const chemin of ['/serveur.js', '/donnees/contenu.json', '/images/..%2fcontenu.json', '/constructor']) {
    assert.equal((await fetch(base + chemin)).status, 404, chemin);
  }
});
