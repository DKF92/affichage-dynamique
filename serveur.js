'use strict';
// Le serveur garde le contenu validé et l'envoie aussitôt à tous les postes connectés.
// Il n'utilise que Node.js : aucune installation supplémentaire.

const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

const PORT = Number(process.env.PORT) || 4321;
const TAILLE_MAX = 12 * 1024 * 1024;
const INTERVALLE_SIGNAL = 15000;

const PAGES = {
  '/': ['gestion.html', 'text/html; charset=utf-8'],
  '/ecran': ['ecran.html', 'text/html; charset=utf-8'],
  '/gestion.js': ['gestion.js', 'text/javascript; charset=utf-8'],
  '/ecran.js': ['ecran.js', 'text/javascript; charset=utf-8'],
  '/affiche.js': ['affiche.js', 'text/javascript; charset=utf-8'],
  '/direct.js': ['direct.js', 'text/javascript; charset=utf-8'],
  '/hors-ligne.js': ['hors-ligne.js', 'text/javascript; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
  '/manifest.webmanifest': ['manifest.webmanifest', 'application/manifest+json'],
  '/icone-192.png': ['icone-192.png', 'image/png'],
  '/icone-512.png': ['icone-512.png', 'image/png'],
};

const CONTENU_INITIAL = {
  version: 0,
  titre: 'Bienvenue',
  message: 'Votre premier contenu apparaîtra ici.',
  couleur: '#14532d',
  image: null,
  positions: { portrait: null, paysage: null },
};

class ErreurSaisie extends Error {}

function lireTexte(valeur, max, nom) {
  if (typeof valeur !== 'string') throw new ErreurSaisie(`${nom} : texte attendu.`);
  const texte = valeur.trim();
  if (texte.length > max) throw new ErreurSaisie(`${nom} : ${max} caractères au maximum.`);
  return texte;
}

// Position du centre du texte, en pourcentage de l'écran. null = position proposée.
function lirePosition(position) {
  if (position == null) return null;
  const { x, y } = position;
  const valide = (n) => Number.isFinite(n) && n >= 0 && n <= 100;
  if (!valide(x) || !valide(y)) throw new ErreurSaisie('Position du texte incorrecte.');
  return { x, y };
}

function creerServeur({ dossier = path.join(__dirname, 'donnees') } = {}) {
  const dossierImages = path.join(dossier, 'images');
  const fichierContenu = path.join(dossier, 'contenu.json');
  fs.mkdirSync(dossierImages, { recursive: true });

  let contenu = CONTENU_INITIAL;
  if (fs.existsSync(fichierContenu)) {
    try {
      contenu = JSON.parse(fs.readFileSync(fichierContenu, 'utf8'));
    } catch {
      const copie = `${fichierContenu}.illisible-${Date.now()}`;
      fs.renameSync(fichierContenu, copie);
      console.error(`Le contenu enregistré était illisible. Il a été mis de côté dans ${copie}`);
    }
  }
  const postes = new Map(); // réponse HTTP ouverte -> 'ecran' ou 'gestion'

  const envoyer = (res, evenement, donnees) =>
    res.write(`event: ${evenement}\ndata: ${JSON.stringify(donnees)}\n\n`);
  const diffuser = (evenement, donnees) => {
    for (const res of postes.keys()) envoyer(res, evenement, donnees);
  };
  const compter = () => ({ ecrans: [...postes.values()].filter((r) => r === 'ecran').length });

  function enregistrerImage(image) {
    if (image == null || image === '') return null;
    if (typeof image !== 'string') throw new ErreurSaisie('Image incorrecte.');
    const existante = /^\/images\/([a-f0-9]{64}\.jpg)$/.exec(image);
    if (existante) {
      if (!fs.existsSync(path.join(dossierImages, existante[1]))) {
        throw new ErreurSaisie("Cette image n'existe plus, choisissez-la de nouveau.");
      }
      return image;
    }
    const prefixe = 'data:image/jpeg;base64,';
    if (!image.startsWith(prefixe)) throw new ErreurSaisie('Image incorrecte.');
    const octets = Buffer.from(image.slice(prefixe.length), 'base64');
    if (octets[0] !== 0xff || octets[1] !== 0xd8) throw new ErreurSaisie('Image incorrecte.');
    const nom = `${crypto.createHash('sha256').update(octets).digest('hex')}.jpg`;
    fs.writeFileSync(path.join(dossierImages, nom), octets);
    return `/images/${nom}`;
  }

  function valider(saisie) {
    if (!saisie || typeof saisie !== 'object') throw new ErreurSaisie('Contenu incorrect.');
    const titre = lireTexte(saisie.titre, 80, 'Titre');
    const message = lireTexte(saisie.message, 300, 'Message');
    if (!/^#[0-9a-f]{6}$/i.test(saisie.couleur)) throw new ErreurSaisie('Couleur incorrecte.');
    const positions = {
      portrait: lirePosition(saisie.positions?.portrait),
      paysage: lirePosition(saisie.positions?.paysage),
    };
    if (!titre && !message && !saisie.image) {
      throw new ErreurSaisie('Écrivez un texte ou choisissez une image.');
    }
    const image = enregistrerImage(saisie.image);
    const nouveau = {
      version: contenu.version + 1, titre, message, couleur: saisie.couleur, image, positions,
    };
    // Écriture en deux temps : une coupure de courant ne peut pas laisser un fichier à moitié écrit.
    fs.writeFileSync(`${fichierContenu}.tmp`, JSON.stringify(nouveau, null, 2));
    fs.renameSync(`${fichierContenu}.tmp`, fichierContenu);
    contenu = nouveau;
    diffuser('contenu', contenu);
    return contenu;
  }

  const repondreJson = (res, code, donnees) => {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(donnees));
  };

  function recevoirContenu(req, res) {
    // Exiger du JSON empêche un autre site web d'envoyer un contenu à l'insu de l'utilisateur.
    if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) {
      req.resume();
      return repondreJson(res, 415, { erreur: 'Format non accepté.' });
    }
    const morceaux = [];
    let taille = 0;
    req.on('data', (morceau) => {
      taille += morceau.length;
      if (taille <= TAILLE_MAX) morceaux.push(morceau);
    });
    req.on('end', () => {
      if (taille > TAILLE_MAX) return repondreJson(res, 413, { erreur: 'Image trop lourde.' });
      try {
        const nouveau = valider(JSON.parse(Buffer.concat(morceaux).toString('utf8')));
        repondreJson(res, 200, { contenu: nouveau, ...compter() });
      } catch (e) {
        if (e instanceof ErreurSaisie || e instanceof SyntaxError) {
          return repondreJson(res, 400, { erreur: e instanceof SyntaxError ? 'Contenu incorrect.' : e.message });
        }
        console.error(e);
        repondreJson(res, 500, { erreur: "Le contenu n'a pas pu être enregistré." });
      }
    });
  }

  function ouvrirDirect(req, res, role) {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Accel-Buffering': 'no',
    });
    postes.set(res, role);
    envoyer(res, 'contenu', contenu);
    diffuser('postes', compter());
    res.on('close', () => {
      postes.delete(res);
      diffuser('postes', compter());
    });
  }

  function envoyerFichier(res, fichier, type, cache) {
    fs.readFile(fichier, (erreur, octets) => {
      if (erreur) return repondreJson(res, 404, { erreur: 'Page introuvable.' });
      res.writeHead(200, { 'Content-Type': type, 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff' });
      res.end(octets);
    });
  }

  const serveur = http.createServer((req, res) => {
    const [chemin, recherche] = req.url.split('?');
    if (req.method === 'POST' && chemin === '/api/contenu') return recevoirContenu(req, res);
    if (req.method !== 'GET') {
      req.resume();
      return repondreJson(res, 405, { erreur: 'Action non acceptée.' });
    }
    if (chemin === '/api/direct') {
      const role = new URLSearchParams(recherche).get('role') === 'ecran' ? 'ecran' : 'gestion';
      return ouvrirDirect(req, res, role);
    }
    if (chemin === '/api/adresses') {
      return repondreJson(res, 200, adressesReseau().map((ip) => `http://${ip}:${serveur.address().port}`));
    }
    const image = /^\/images\/([a-f0-9]{64}\.jpg)$/.exec(chemin);
    if (image) {
      return envoyerFichier(res, path.join(dossierImages, image[1]), 'image/jpeg', 'public, max-age=31536000, immutable');
    }
    if (Object.hasOwn(PAGES, chemin)) {
      const [fichier, type] = PAGES[chemin];
      return envoyerFichier(res, path.join(__dirname, 'public', fichier), type, 'no-cache');
    }
    repondreJson(res, 404, { erreur: 'Page introuvable.' });
  });

  // Signal régulier : il permet à chaque poste de repérer une liaison coupée.
  const signal = setInterval(() => diffuser('signal', {}), INTERVALLE_SIGNAL);
  signal.unref();
  serveur.on('close', () => clearInterval(signal));
  return serveur;
}

function adressesReseau() {
  const virtuelle = /vethernet|virtualbox|vmware|wsl|docker|^br-|loopback/i;
  return Object.entries(os.networkInterfaces())
    .filter(([nom]) => !virtuelle.test(nom))
    .flatMap(([, liste]) => liste)
    .filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))
    .map((a) => a.address);
}

function demarrer() {
  const adresse = `http://localhost:${PORT}`;
  const ouvrir = () => {
    if (process.argv.includes('--ouvrir') && process.platform === 'win32') {
      spawn('cmd', ['/c', 'start', '', adresse], { stdio: 'ignore' }).on('error', () => {});
    }
  };
  const serveur = creerServeur();
  serveur.on('error', (e) => {
    if (e.code !== 'EADDRINUSE') throw e;
    console.error(`\nLe port ${PORT} est déjà utilisé : l'application est sans doute déjà démarrée.\nOuvrez ${adresse}\n`);
    ouvrir();
    process.exitCode = 1;
  });
  serveur.listen(PORT, () => {
    console.log("\nL'application est démarrée. Laissez cette fenêtre ouverte.\n");
    console.log(`  Saisir un contenu    : ${adresse}`);
    console.log(`  Écran (ce PC)        : ${adresse}/ecran`);
    for (const ip of adressesReseau()) console.log(`  Écran (même Wi-Fi)   : http://${ip}:${PORT}/ecran`);
    console.log('\nPour arrêter : Ctrl + C\n');
    ouvrir();
  });
}

if (require.main === module) demarrer();
module.exports = { creerServeur };
