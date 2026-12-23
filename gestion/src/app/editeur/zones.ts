import type {
  Format,
  Media,
  Place,
  Zone,
  ZoneForme,
  ZoneImage,
  ZoneTexte,
  ZoneVideo,
} from '../../../../commun/contenu';
import { DIMENSIONS } from './geometrie';

// Création et transformation des zones.
export type Places = Record<Format, Place>;
export const PLEIN_ECRAN: Place = { x: 0, y: 0, l: 100, h: 100, rotation: 0 };

// crypto.randomUUID n'existe pas sur une adresse http:// du réseau local.
const nouvelId = () =>
  Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10).padEnd(8, '0');

export function encreSur(fond: string) {
  const [r, v, b] = [1, 3, 5].map((i) => parseInt(fond.slice(i, i + 2), 16));
  return r * 0.299 + v * 0.587 + b * 0.114 > 150 ? '#111111' : '#ffffff';
}

export function creerTexte(places: Places, sur: string, fond: string | null = null): ZoneTexte {
  return {
    id: nouvelId(),
    type: 'texte',
    places,
    opacite: 100,
    arrondi: 0,
    texte: 'Votre texte',
    couleur: encreSur(fond ?? sur),
    fond,
    police: 'montserrat',
    gras: true,
    italique: false,
    alignement: 'centre',
    vertical: 'milieu',
    tailles: null,
  };
}

// Un fichier prêt de la médiathèque devient une zone image ou vidéo.
export function creerMedia({ type, adresse }: Media, places: Places): ZoneImage | ZoneVideo {
  const commun = {
    id: nouvelId(),
    places,
    opacite: 100,
    arrondi: 0,
    ajustement: 'entiere' as const,
  };
  return type === 'video'
    ? { ...commun, type, video: adresse! }
    : { ...commun, type: 'image', image: adresse! };
}

export function creerForme(places: Places): ZoneForme {
  return {
    id: nouvelId(),
    type: 'forme',
    places,
    opacite: 100,
    arrondi: 0,
    forme: 'rectangle',
    couleur: '#ffcf3f',
  };
}

// Chaque nouvelle zone est un peu décalée, pour ne pas cacher exactement la précédente.
export function placesTexte(rang: number): Places {
  const y = 38 + (rang % 5) * 5;
  return {
    paysage: { x: 20, y, l: 60, h: 20, rotation: 0 },
    portrait: { x: 10, y, l: 80, h: 14, rotation: 0 },
  };
}

// La zone prend la forme de l'image, dans chaque format.
export function placesImage(proportion: number, rang: number): Places {
  const placer = (format: Format, lMax: number, hMax: number): Place => {
    const { L, H } = DIMENSIONS[format];
    const l = Math.min((lMax / 100) * L, (hMax / 100) * H * proportion);
    const largeur = (l / L) * 100;
    const hauteur = (l / proportion / H) * 100;
    const decalage = (rang % 5) * 3;
    return {
      x: (100 - largeur) / 2 + decalage,
      y: (100 - hauteur) / 2 + decalage,
      l: largeur,
      h: hauteur,
      rotation: 0,
    };
  };
  return { paysage: placer('paysage', 50, 60), portrait: placer('portrait', 80, 45) };
}

export function dupliquer(zone: Zone): Zone {
  const decaler = (place: Place) => ({
    ...place,
    x: Math.min(place.x + 3, 100 - place.l / 2),
    y: Math.min(place.y + 3, 100 - place.h / 2),
  });
  const { paysage, portrait } = zone.places;
  return {
    ...zone,
    id: nouvelId(),
    places: { paysage: decaler(paysage), portrait: decaler(portrait) },
  };
}

export function nommer(zone: Zone): string {
  if (zone.type === 'texte') return zone.texte.trim().split('\n')[0] || 'Texte vide';
  if (zone.type === 'forme') return 'Zone de couleur';
  return zone.type === 'image' ? 'Image' : 'Vidéo';
}
