// Ce que le serveur envoie aux postes. À garder identique à serveur/src/contenu/zones.dto.ts.
export type Format = 'portrait' | 'paysage';
export const FORMATS: Format[] = ['paysage', 'portrait'];

// Place d'une zone, en pourcentage de l'écran. (x, y) est son coin haut gauche avant rotation.
export interface Place {
  x: number;
  y: number;
  l: number;
  h: number;
  rotation: number; // en degrés, autour du centre de la zone
}

interface ZoneCommune {
  id: string;
  places: Record<Format, Place>; // une place propre à chaque format
  opacite: number; // de 5 à 100
  arrondi: number; // rayon des coins, en points
}

export type Police = 'inter' | 'montserrat' | 'oswald' | 'playfair' | 'pacifico';

export interface ZoneTexte extends ZoneCommune {
  type: 'texte';
  texte: string;
  couleur: string;
  fond: string | null; // null = transparent
  police: Police;
  gras: boolean;
  italique: boolean;
  alignement: 'gauche' | 'centre' | 'droite';
  vertical: 'haut' | 'milieu' | 'bas';
  tailles: Record<Format, number> | null; // en points ; null = le texte remplit sa zone
}

export interface ZoneImage extends ZoneCommune {
  type: 'image';
  image: string;
  // entiere : toute l'image ; floue : toute l'image, bords comblés par un flou ; remplir : recadrée.
  // Dans les trois cas, l'image garde ses proportions.
  ajustement: 'entiere' | 'floue' | 'remplir';
}

// Toujours lue en boucle et sans le son : les navigateurs refusent de lancer seuls une vidéo sonore.
export interface ZoneVideo extends ZoneCommune {
  type: 'video';
  video: string;
  ajustement: ZoneImage['ajustement'];
}

export interface ZoneForme extends ZoneCommune {
  type: 'forme';
  forme: 'rectangle' | 'ellipse';
  couleur: string;
}

// Pour ajouter un type (météo, horloge…) : le décrire ici, dans zones.dto.ts, et le dessiner dans
// affiche.ts. Un écran qui ne connaît pas encore un type l'ignore et affiche le reste.
export type Zone = ZoneTexte | ZoneImage | ZoneVideo | ZoneForme;

export interface Contenu {
  version: number;
  couleur: string; // fond de l'affiche
  zones: Zone[]; // de l'arrière vers l'avant
}

// Une entreprise a plusieurs affichages. Chacun a son contenu, son lien et ses écrans.
export interface Affichage {
  id: string;
  nom: string;
  contenu: Contenu; // ce que montrent ses écrans en ce moment
}

// Un écran installé avec sa propre clé. Voir serveur/src/ecrans/ecrans.service.ts.
export interface Ecran {
  id: string;
  nom: string;
  affichageId: string | null; // null : son affichage a été supprimé
  connecte: boolean;
  vuLe: string; // dernière connexion ou déconnexion
}

// Un fichier de la médiathèque. À garder identique à serveur/src/medias/medias.service.ts.
export interface Media {
  id: string;
  nom: string;
  etat: 'attente' | 'conversion' | 'pret' | 'echec';
  probleme: string | null; // pourquoi la conversion a échoué
  // Connus une fois le fichier prêt
  type: 'image' | 'video' | null;
  adresse: string | null;
  apercu: string | null;
  largeur: number | null;
  hauteur: number | null;
  duree: number | null; // en secondes, pour une vidéo
  poids: number; // en octets
  creeLe: string;
  progres?: number; // de 0 à 99, pendant la conversion
}

// Image fixe d'une vidéo : montrée avant le démarrage, ou si l'appareil ne sait pas lire la vidéo.
export const apercuVideo = (video: string) => video.replace(/\.mp4$/, '-apercu.jpg');
