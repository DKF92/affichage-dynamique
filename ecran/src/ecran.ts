import { dessinerAffiche, effacerAffiche } from '../../commun/affiche';
import type { Contenu } from '../../commun/contenu';
import { ouvrirDirect } from '../../commun/direct';

const cadre = document.getElementById('cadre')!;
const reglages = document.getElementById('reglages')!;
const nonRelie = document.getElementById('non-relie')!;
const horsLiaison = document.getElementById('hors-liaison')!;

function lireMemoire<T>(cle: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(cle) ?? 'null');
  } catch {
    return null;
  }
}
function garder(cle: string, valeur: unknown) {
  try {
    localStorage.setItem(cle, JSON.stringify(valeur));
  } catch {
    /* mémoire indisponible */
  }
}

let affiche: Contenu | null = null; // contenu visible en ce moment
let attendu: Contenu | null = null; // dernier contenu reçu
let rotation = lireMemoire<number>('rotation') || 0;

function dessiner(refaire = false) {
  if (!affiche) return;
  const couche = rotation % 180 !== 0;
  const largeur = couche ? window.innerHeight : window.innerWidth;
  const hauteur = couche ? window.innerWidth : window.innerHeight;
  cadre.style.width = largeur + 'px';
  cadre.style.height = hauteur + 'px';
  cadre.style.transform = 'translate(-50%, -50%) rotate(' + rotation + 'deg)';
  dessinerAffiche(cadre, affiche, largeur, hauteur, refaire);
}

function charger(adresse: string) {
  return new Promise<void>((pret, echec) => {
    const image = new Image();
    image.onload = () => pret();
    image.onerror = echec;
    image.src = adresse;
  });
}

// L'ancien contenu reste visible tant que les nouvelles images ne sont pas toutes téléchargées.
function recevoir(contenu: Contenu) {
  attendu = contenu;
  const images = contenu.zones.map((zone) => (zone.type === 'image' ? zone.image : ''));
  Promise.all(images.filter(Boolean).map(charger)).then(
    () => {
      if (attendu !== contenu) return;
      affiche = contenu;
      garder(MEMOIRE, contenu);
      dessiner();
    },
    () =>
      setTimeout(() => {
        if (attendu === contenu) recevoir(contenu);
      }, 5000),
  );
}

// La clé relie l'écran à son entreprise. Elle arrive dans l'adresse, puis reste en mémoire.
const ancienneCle = lireMemoire<string>('cle');
const cle = (/[?&]cle=([^&]+)/.exec(location.search) || [])[1] || ancienneCle;
if (cle !== ancienneCle) garder('cle', cle);
// Une mémoire par clé : deux affichages ouverts dans le même navigateur ne se mélangent pas.
const MEMOIRE = 'contenu:' + (cle || '');

// L'application a été mise à jour pendant que cet écran restait ouvert : son ancien programme ne
// saurait pas forcément dessiner les nouvelles affiches. Un seul essai par version, pour ne pas
// recharger sans fin ; et seulement si la page répond, pour ne jamais laisser une page d'erreur.
function verifierProgramme({ numero }: { numero: string }) {
  if (!numero || numero === document.documentElement.dataset.programme) return;
  fetch('/ecran/', { cache: 'no-store' })
    .then((reponse) => {
      if (!reponse.ok || sessionStorage.getItem('programme') === numero) return;
      sessionStorage.setItem('programme', numero); // propre à cet onglet
      location.reload();
    })
    .catch(() => {}); // serveur reparti ou mémoire indisponible : l'affiche reste telle quelle
}

const memoire = lireMemoire<Contenu>(MEMOIRE);
if (memoire?.zones) recevoir(memoire); // une mémoire d'avant les zones est ignorée
ouvrirDirect(
  'ecran',
  {
    programme: verifierProgramme,
    contenu: (contenu) => {
      nonRelie.hidden = true;
      recevoir(contenu);
    },
    etat: (relie) => {
      horsLiaison.hidden = relie;
    },
    nonRelie: () => {
      attendu = affiche = null;
      garder(MEMOIRE, null);
      effacerAffiche(cadre);
      nonRelie.hidden = false;
    },
  },
  cle,
);
window.addEventListener('resize', () => dessiner());
// La taille des textes dépend de la police : on la recalcule quand une police vient d'arriver.
document.fonts?.addEventListener('loadingdone', () => dessiner(true));

let minuterie: number | undefined;
function montrerReglages() {
  reglages.hidden = false;
  document.body.style.cursor = 'auto';
  clearTimeout(minuterie);
  minuterie = window.setTimeout(() => {
    reglages.hidden = true;
    document.body.style.cursor = 'none';
  }, 4000);
}
['mousemove', 'touchstart', 'keydown'].forEach((e) => window.addEventListener(e, montrerReglages));
montrerReglages();

document.getElementById('plein-ecran')!.onclick = () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
};
document.getElementById('tourner')!.onclick = () => {
  rotation = (rotation + 90) % 360;
  garder('rotation', rotation);
  dessiner();
};

if ('serviceWorker' in navigator)
  navigator.serviceWorker.register('/ecran/hors-ligne.js').catch(() => {});
