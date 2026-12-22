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

export interface ZoneForme extends ZoneCommune {
  type: 'forme';
  forme: 'rectangle' | 'ellipse';
  couleur: string;
}

// Pour ajouter un type (vidéo, météo…) : le décrire ici, dans zones.dto.ts, et le dessiner dans
// affiche.ts. Un écran qui ne connaît pas encore un type l'ignore et affiche le reste.
export type Zone = ZoneTexte | ZoneImage | ZoneForme;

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
