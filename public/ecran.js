'use strict';
const cadre = document.getElementById('cadre');
const reglages = document.getElementById('reglages');
const horsLiaison = document.getElementById('hors-liaison');

const lireMemoire = (cle) => { try { return JSON.parse(localStorage.getItem(cle)); } catch (e) { return null; } };
const garder = (cle, valeur) => { try { localStorage.setItem(cle, JSON.stringify(valeur)); } catch (e) { /* mémoire indisponible */ } };

let affiche = null; // contenu visible en ce moment
let attendu = null; // dernier contenu reçu
let rotation = lireMemoire('rotation') || 0;

function dessiner() {
  if (!affiche) return;
  const couche = rotation % 180 !== 0;
  const largeur = couche ? window.innerHeight : window.innerWidth;
  const hauteur = couche ? window.innerWidth : window.innerHeight;
  cadre.style.width = largeur + 'px';
  cadre.style.height = hauteur + 'px';
  cadre.style.transform = 'translate(-50%, -50%) rotate(' + rotation + 'deg)';
  dessinerAffiche(cadre, affiche, largeur, hauteur);
}

// L'ancien contenu reste visible tant que la nouvelle image n'est pas téléchargée.
function recevoir(contenu) {
  attendu = contenu;
  const montrer = () => {
    if (attendu !== contenu) return;
    affiche = contenu;
    garder('contenu', contenu);
    dessiner();
  };
  if (!contenu.image) return montrer();
  const image = new Image();
  image.onload = montrer;
  image.onerror = () => setTimeout(() => { if (attendu === contenu) recevoir(contenu); }, 5000);
  image.src = contenu.image;
}

const memoire = lireMemoire('contenu');
if (memoire) recevoir(memoire);
ouvrirDirect('ecran', {
  contenu: recevoir,
  postes: () => {},
  etat: (relie) => { horsLiaison.hidden = relie; },
});
window.addEventListener('resize', dessiner);

let minuterie;
function montrerReglages() {
  reglages.hidden = false;
  document.body.style.cursor = 'auto';
  clearTimeout(minuterie);
  minuterie = setTimeout(() => {
    reglages.hidden = true;
    document.body.style.cursor = 'none';
  }, 4000);
}
['mousemove', 'touchstart', 'keydown'].forEach((e) => window.addEventListener(e, montrerReglages));
montrerReglages();

document.getElementById('plein-ecran').onclick = () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
};
document.getElementById('tourner').onclick = () => {
  rotation = (rotation + 90) % 360;
  garder('rotation', rotation);
  dessiner();
};
