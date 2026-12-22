import type { Zone } from './zones.dto.js';

export interface Contenu {
  version: number;
  couleur: string;
  zones: Zone[];
}

// Ce que montre un affichage tant que personne n'a rien validé.
export const CONTENU_INITIAL: Contenu = {
  version: 0,
  couleur: '#14532d',
  zones: [
    {
      id: 'bienvenue',
      type: 'texte',
      places: {
        portrait: { x: 8, y: 35, l: 84, h: 30, rotation: 0 },
        paysage: { x: 10, y: 25, l: 80, h: 50, rotation: 0 },
      },
      opacite: 100,
      arrondi: 0,
      texte: 'Bienvenue',
      couleur: '#ffffff',
      fond: null,
      police: 'montserrat',
      gras: true,
      italique: false,
      alignement: 'centre',
      vertical: 'milieu',
      tailles: null,
    },
  ],
};
