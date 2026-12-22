'use strict';
const $ = (id) => document.getElementById(id);
const champs = { titre: $('titre'), message: $('message'), couleur: $('couleur') };
const COTE_MAX = 1920;

let enLigne = null; // dernier contenu validé, celui que montrent les écrans
let image = null;
let positions = { portrait: null, paysage: null };
let modifie = false;
let envoiEnCours = false;

const saisie = () => ({
  titre: champs.titre.value.trim(),
  message: champs.message.value.trim(),
  couleur: champs.couleur.value,
  image,
  positions,
});

function remplir(contenu) {
  champs.titre.value = contenu.titre;
  champs.message.value = contenu.message;
  champs.couleur.value = contenu.couleur;
  image = contenu.image;
  positions = { ...contenu.positions };
  $('image').value = '';
  modifie = false;
  $('autre-version').hidden = true;
  dessinerApercus();
}

function dessinerApercus() {
  $('retirer-image').hidden = !image;
  for (const figure of document.querySelectorAll('figure')) {
    const cadre = figure.querySelector('.apercu');
    const resultat = dessinerAffiche(cadre, saisie(), cadre.clientWidth, cadre.clientHeight);
    figure.querySelector('.alerte').hidden = resultat.lisible;
    if (resultat.bloc) rendreDeplacable(cadre, resultat.bloc, resultat.format);
  }
}

function changer() {
  modifie = true;
  $('retour').textContent = '';
  dessinerApercus();
}

function rendreDeplacable(cadre, bloc, format) {
  bloc.addEventListener('pointerdown', (depart) => {
    depart.preventDefault();
    bloc.setPointerCapture(depart.pointerId);
    const zoom = cadre.clientWidth / bloc.parentNode.offsetWidth;
    const L = bloc.parentNode.offsetWidth;
    const H = bloc.parentNode.offsetHeight;
    const centre = { x: bloc.offsetLeft + bloc.offsetWidth / 2, y: bloc.offsetTop + bloc.offsetHeight / 2 };
    const borner = (n) => Math.max(0, Math.min(100, n));
    bloc.onpointermove = (e) => {
      positions[format] = {
        x: borner(((centre.x + (e.clientX - depart.clientX) / zoom) / L) * 100),
        y: borner(((centre.y + (e.clientY - depart.clientY) / zoom) / H) * 100),
      };
      placerBloc(bloc, positions[format], L, H);
      modifie = true;
      $('retour').textContent = '';
    };
    bloc.onpointerup = bloc.onpointercancel = () => { bloc.onpointermove = null; };
  });
}

// L'image est ramenée à une taille raisonnable avant l'envoi, sans changer ses proportions.
async function preparerImage(fichier) {
  const adresse = URL.createObjectURL(fichier);
  try {
    const source = new Image();
    source.src = adresse;
    await source.decode();
    const reduction = Math.min(1, COTE_MAX / Math.max(source.naturalWidth, source.naturalHeight));
    const toile = document.createElement('canvas');
    toile.width = Math.max(1, Math.round(source.naturalWidth * reduction));
    toile.height = Math.max(1, Math.round(source.naturalHeight * reduction));
    const dessin = toile.getContext('2d');
    dessin.fillStyle = '#ffffff';
    dessin.fillRect(0, 0, toile.width, toile.height);
    dessin.drawImage(source, 0, 0, toile.width, toile.height);
    return toile.toDataURL('image/jpeg', 0.88);
  } finally {
    URL.revokeObjectURL(adresse);
  }
}

$('image').onchange = async (e) => {
  const fichier = e.target.files[0];
  if (!fichier) return;
  try {
    image = await preparerImage(fichier);
    changer();
  } catch {
    e.target.value = '';
    $('retour').textContent = "Cette image ne peut pas être lue. Essayez un fichier JPG ou PNG.";
  }
};
$('retirer-image').onclick = () => { image = null; $('image').value = ''; changer(); };
$('replacer').onclick = () => { positions = { portrait: null, paysage: null }; changer(); };
$('reprendre').onclick = () => remplir(enLigne);
Object.values(champs).forEach((champ) => champ.addEventListener('input', changer));
window.addEventListener('resize', dessinerApercus);

$('formulaire').onsubmit = async (e) => {
  e.preventDefault();
  const envoye = JSON.stringify(saisie());
  envoiEnCours = true;
  $('valider').disabled = true;
  $('retour').textContent = 'Envoi…';
  try {
    const reponse = await fetch('/api/contenu', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: envoye,
    });
    const resultat = await reponse.json();
    if (!reponse.ok) throw new Error(resultat.erreur);
    if (!enLigne || resultat.contenu.version >= enLigne.version) enLigne = resultat.contenu;
    // Si la personne a continué à écrire pendant l'envoi, sa nouvelle saisie est conservée.
    if (JSON.stringify(saisie()) === envoye) remplir(enLigne);
    const n = resultat.ecrans;
    $('retour').textContent = n === 0
      ? "Enregistré. Aucun écran n'est connecté pour l'instant."
      : `Envoyé à ${n} écran${n > 1 ? 's' : ''}.`;
  } catch (erreur) {
    $('retour').textContent = erreur instanceof TypeError
      ? "Pas de liaison avec l'application. Votre saisie est conservée, réessayez."
      : erreur.message;
  } finally {
    envoiEnCours = false;
    $('valider').disabled = false;
  }
};

let relie = false;
let ecrans = 0;
function montrerEtat() {
  $('etat').textContent = relie
    ? `${ecrans} écran${ecrans > 1 ? 's' : ''} connecté${ecrans > 1 ? 's' : ''}`
    : 'Liaison coupée, nouvelle tentative…';
  $('etat').classList.toggle('coupe', !relie);
}

ouvrirDirect('gestion', {
  contenu(contenu) {
    const nouveau = !enLigne || contenu.version !== enLigne.version;
    enLigne = contenu;
    if (!nouveau || envoiEnCours) return;
    if (modifie) $('autre-version').hidden = false;
    else remplir(contenu);
  },
  postes(nombre) { ecrans = nombre.ecrans; montrerEtat(); },
  etat(valeur) { relie = valeur; montrerEtat(); },
});

fetch('/api/adresses').then((r) => r.json()).then((adresses) => {
  if (!adresses.length) return;
  for (const adresse of adresses) {
    const ligne = document.createElement('li');
    ligne.textContent = adresse + '/ecran';
    $('adresses').querySelector('ul').appendChild(ligne);
  }
  $('adresses').hidden = false;
}).catch(() => {});
