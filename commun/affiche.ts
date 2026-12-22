import type { Contenu, Format } from './contenu';

// Dessine une affiche. L'aperçu et l'écran utilisent ce même code : ce qu'on voit est ce qui s'affiche.
// Le petit côté mesure toujours 1080 points, puis l'ensemble est agrandi ou réduit sans déformation.
const PETIT_COTE = 1080;
const MARGE = 0.05;
const ECHELLE_LISIBLE = 0.5;

function couleurTexte(fond: string) {
  const [r, v, b] = [1, 3, 5].map((i) => parseInt(fond.slice(i, i + 2), 16));
  return r * 0.299 + v * 0.587 + b * 0.114 > 150 ? '#111111' : '#ffffff';
}

function creer<B extends keyof HTMLElementTagNameMap>(
  balise: B,
  classe: string,
  parent: HTMLElement,
) {
  const element = document.createElement(balise);
  element.className = classe;
  parent.appendChild(element);
  return element;
}

export interface Affiche {
  bloc: HTMLElement | null; // le texte, s'il y en a un
  lisible: boolean; // faux si le texte a dû devenir trop petit
}

export function dessinerAffiche(
  cadre: HTMLElement,
  contenu: Omit<Contenu, 'version'>,
  largeur: number,
  hauteur: number,
): Affiche {
  const format: Format = hauteur > largeur ? 'portrait' : 'paysage';
  const zoom = Math.min(largeur, hauteur) / PETIT_COTE;
  const L = largeur / zoom;
  const H = hauteur / zoom;

  cadre.textContent = '';
  const scene = creer('div', 'scene', cadre);
  scene.style.width = L + 'px';
  scene.style.height = H + 'px';
  scene.style.transform = 'scale(' + zoom + ')';
  scene.style.backgroundColor = contenu.couleur;

  if (contenu.image) {
    creer('img', 'image-fond', scene).src = contenu.image;
    creer('img', 'image-entiere', scene).src = contenu.image;
  }
  if (!contenu.titre && !contenu.message) return { bloc: null, lisible: true };

  const bloc = creer('div', 'bloc-texte', scene);
  bloc.style.color = couleurTexte(contenu.couleur);
  bloc.style.maxWidth = L * (1 - 2 * MARGE) + 'px';
  if (contenu.image) bloc.style.backgroundColor = contenu.couleur + 'e6';
  if (contenu.titre) creer('div', 'titre', bloc).textContent = contenu.titre;
  if (contenu.message) creer('div', 'message', bloc).textContent = contenu.message;

  // Le texte rétrécit jusqu'à tenir. Sur une image, il ne peut en couvrir qu'une partie.
  const hauteurMax = H * (contenu.image ? 0.5 : 1 - 2 * MARGE);
  let echelle = contenu.image ? 1 : 1.5;
  const appliquer = () => {
    bloc.style.fontSize = 100 * echelle + 'px';
  };
  const deborde = () => bloc.offsetHeight > hauteurMax || bloc.scrollWidth > bloc.clientWidth;
  appliquer();
  while (deborde() && echelle > 0.2) {
    echelle -= 0.05;
    appliquer();
  }

  const position = contenu.positions[format] || { x: 50, y: contenu.image ? 100 : 50 };
  placerBloc(bloc, position, L, H);
  return { bloc, lisible: echelle >= ECHELLE_LISIBLE };
}

// Place le centre du bloc, en le gardant toujours entier dans l'écran.
export function placerBloc(
  bloc: HTMLElement,
  position: { x: number; y: number },
  L: number,
  H: number,
) {
  const marge = PETIT_COTE * MARGE;
  const borner = (centre: number, taille: number, total: number) => {
    const debut = centre - taille / 2;
    return Math.max(marge, Math.min(total - marge - taille, debut));
  };
  bloc.style.left = borner((position.x / 100) * L, bloc.offsetWidth, L) + 'px';
  bloc.style.top = borner((position.y / 100) * H, bloc.offsetHeight, H) + 'px';
}
