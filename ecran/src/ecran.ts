import { dessinerAffiche, effacerAffiche } from '../../commun/affiche';
import { apercuVideo, type Contenu } from '../../commun/contenu';
import { ouvrirDirect } from '../../commun/direct';
import { traceQr } from '../../commun/qr';
import { suivrePleinEcran } from './plein-ecran';

const cadre = document.getElementById('cadre')!;
const reglages = document.getElementById('reglages')!;
const installation = document.getElementById('installation')!;
const message = document.getElementById('message')!;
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
  dessinerAffiche(cadre, affiche, largeur, hauteur, refaire, (v) => videos[v] || v);
}

function charger(adresse: string) {
  return new Promise<void>((pret, echec) => {
    const image = new Image();
    image.onload = () => pret();
    image.onerror = echec;
    image.src = adresse;
  });
}

// Une vidéo est téléchargée en entier avant d'être montrée : elle tourne ensuite sans réseau, même
// si le serveur s'arrête. Au-delà de cette taille, trop lourde pour certains appareils, elle est lue
// au fil du téléchargement.
const VIDEO_EN_MEMOIRE = 300 * 1024 * 1024;
const videos: Record<string, string> = {}; // adresse d'une vidéo → sa copie sur cet appareil

function chargerVideo(adresse: string) {
  if (videos[adresse]) return Promise.resolve();
  return fetch(adresse).then((reponse) => {
    if (!reponse.ok) throw new Error('Vidéo absente');
    if (Number(reponse.headers.get('content-length')) > VIDEO_EN_MEMOIRE) {
      videos[adresse] = adresse;
      return reponse.body?.cancel();
    }
    return reponse.blob().then((copie) => {
      // Une autre affiche a pu demander la même vidéo entre-temps.
      if (!videos[adresse]) videos[adresse] = URL.createObjectURL(copie);
    });
  });
}

// Garde sur l'appareil les fichiers de cette affiche, et libère les autres.
function ranger(utiles: string[]) {
  Object.keys(videos).forEach((adresse) => {
    if (utiles.indexOf(adresse) >= 0) return;
    if (videos[adresse] !== adresse) URL.revokeObjectURL(videos[adresse]);
    delete videos[adresse];
  });
  // Copies hors réseau (voir hors-ligne.js). D'autres affichages ouverts ici ont aussi les leurs.
  if (!('caches' in window)) return;
  const autres = Object.keys(localStorage)
    .filter((nom) => nom.indexOf('contenu:') === 0)
    .map((nom) => localStorage.getItem(nom))
    .join();
  caches
    .open('ecran-v1')
    .then((cache) =>
      cache.keys().then((demandes) => {
        const gardes = demandes.map((demande) => new URL(demande.url).pathname);
        gardes.forEach((chemin) => {
          if (!/^\/(images|medias)\//.test(chemin) || utiles.indexOf(chemin) >= 0) return;
          const fichier = chemin.replace(/-apercu\.jpg$/, '.mp4');
          if (autres.indexOf(fichier) < 0) cache.delete(chemin);
        });
        // À la toute première ouverture, les fichiers arrivent avant que la copie ne soit en place.
        utiles.forEach((adresse) => {
          if (gardes.indexOf(adresse) < 0 && videos[adresse] !== adresse) {
            cache.add(adresse).catch(() => {});
          }
        });
      }),
    )
    .catch(() => {});
}

// L'ancien contenu reste visible tant que les nouveaux fichiers ne sont pas tous téléchargés.
function recevoir(contenu: Contenu) {
  attendu = contenu;
  const fichiers: string[] = [];
  const attentes: Promise<unknown>[] = [];
  contenu.zones.forEach((zone) => {
    if (zone.type === 'image') {
      fichiers.push(zone.image);
      attentes.push(charger(zone.image));
    } else if (zone.type === 'video') {
      fichiers.push(zone.video, apercuVideo(zone.video));
      attentes.push(charger(apercuVideo(zone.video)), chargerVideo(zone.video));
    }
  });
  Promise.all(attentes).then(
    () => {
      if (attendu !== contenu) return;
      affiche = contenu;
      garder(nomMemoire(identite), contenu);
      dessiner();
      ranger(fichiers);
    },
    () =>
      setTimeout(() => {
        if (attendu === contenu) recevoir(contenu);
      }, 5000),
  );
}

// Qui est cet écran ? Trois cas :
// - installé avec un QR code : il a sa propre clé, gardée sous le nom « ecran » ;
// - ouvert avec le lien d'un affichage : la clé du lien arrive dans l'adresse, puis reste en mémoire ;
// - installé avant les comptes : aucune clé, mais une affiche en mémoire.
// Sinon, il est à installer.
interface Identite {
  cle?: string;
  propre: boolean; // clé à lui, et non celle d'un lien
}
function identifier(): Identite {
  const duLien = (/[?&]cle=([^&]+)/.exec(location.search) || [])[1];
  if (duLien) {
    garder('cle', duLien);
    return { cle: duLien, propre: false };
  }
  const propre = lireMemoire<string>('ecran');
  if (propre) return { cle: propre, propre: true };
  if (!/[?&]installer/.test(location.search)) {
    const ancienne = lireMemoire<string>('cle');
    if (ancienne) return { cle: ancienne, propre: false };
    if (lireMemoire('contenu:')) return { propre: false };
  }
  return { cle: inventerCle(), propre: true };
}

// 32 octets au hasard, en base64url. Seul cet appareil la connaît ; elle ne vaut rien tant que
// personne ne l'a acceptée dans la page de gestion.
function inventerCle() {
  const octets = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode.apply(null, Array.from(octets)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '');
}

// Une mémoire par lien : deux affichages ouverts dans le même navigateur ne se mélangent pas.
const nomMemoire = ({ cle, propre }: Identite) => 'contenu:' + (propre ? 'ecran' : cle || '');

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

// Une seule de ces pages à la fois, ou aucune quand l'affiche est visible.
function montrerPage(page: HTMLElement | null) {
  installation.hidden = page !== installation;
  message.hidden = page !== message;
}
function expliquer(titre: string, texte: string) {
  message.querySelector('h1')!.textContent = titre;
  message.querySelector('p')!.textContent = texte;
  montrerPage(message);
}
function oublierAffiche() {
  attendu = affiche = null;
  garder(nomMemoire(identite), null);
  effacerAffiche(cadre);
  ranger([]);
}
// Dès que l'écran est accepté, sa clé remplace pour de bon le lien ouvert auparavant.
function confirmerCle() {
  if (!identite.propre || lireMemoire('ecran') === identite.cle) return;
  garder('ecran', identite.cle);
  garder('cle', null);
}

let identite = identifier();
let fermer = () => {};
function relier() {
  fermer();
  const memoire = lireMemoire<Contenu>(nomMemoire(identite));
  if (memoire?.zones) recevoir(memoire); // une mémoire d'avant les zones est ignorée
  fermer = ouvrirDirect(
    'ecran',
    {
      programme: verifierProgramme,
      contenu: (contenu) => {
        confirmerCle();
        montrerPage(null);
        recevoir(contenu);
      },
      installation: ({ code, adresse }) => {
        oublierAffiche();
        document.getElementById('code')!.textContent = code.slice(0, 3) + ' ' + code.slice(3);
        const { taille, trace } = traceQr(adresse);
        document.getElementById('qr')!.innerHTML =
          `<svg viewBox="0 0 ${taille} ${taille}" shape-rendering="crispEdges">` +
          `<path fill="#fff" d="M0 0h${taille}v${taille}H0z"/><path d="${trace}"/></svg>`;
        montrerPage(installation);
      },
      sansAffichage: () => {
        confirmerCle();
        oublierAffiche();
        expliquer(
          'Cet écran est relié',
          "Il n'a pas d'affichage. Choisissez-en un dans l'application de gestion, page « Écrans ».",
        );
      },
      etat: (relie) => {
        horsLiaison.hidden = relie;
        // Le code ne vaut plus rien : le serveur en donnera un nouveau.
        if (!relie && !installation.hidden) attendreServeur();
      },
      nonRelie: () => {
        // Le lien a été remplacé ou son affichage supprimé : autant proposer de relier l'écran.
        oublierAffiche();
        identite = { cle: lireMemoire<string>('ecran') || inventerCle(), propre: true };
        relier();
      },
    },
    identite.cle,
  );
}
function attendreServeur() {
  expliquer(
    'Connexion au serveur…',
    "Si cela dure, vérifiez que l'application est démarrée et que cet écran est sur le même réseau.",
  );
}
relier();
if (!attendu) attendreServeur();
window.addEventListener('resize', () => dessiner());
// La taille des textes dépend de la police : on la recalcule quand une police vient d'arriver.
document.fonts?.addEventListener('loadingdone', () => dessiner(true));

// Certains appareils mettent la vidéo en pause (veille, autre application au premier plan).
setInterval(() => {
  cadre.querySelectorAll('video').forEach((video) => {
    if (!video.paused || video.error) return;
    const lecture = video.play();
    if (lecture) lecture.catch(() => {});
  });
}, 5000);

suivrePleinEcran(reglages);
document.getElementById('tourner')!.onclick = () => {
  rotation = (rotation + 90) % 360;
  garder('rotation', rotation);
  dessiner();
};

if ('serviceWorker' in navigator)
  navigator.serviceWorker.register('/ecran/hors-ligne.js').catch(() => {});
