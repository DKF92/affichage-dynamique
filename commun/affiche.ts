import type { Contenu, Format, Police, Zone, ZoneImage, ZoneTexte } from './contenu';

// Dessine une affiche. L'éditeur et l'écran utilisent ce même code : ce qu'on voit est ce qui s'affiche.
// Le petit côté mesure toujours 1080 points, puis l'ensemble est agrandi ou réduit sans déformation.
export const PETIT_COTE = 1080;
export const TAILLE_LISIBLE = 30;
const TAILLE_MIN = 10;
const TAILLE_MAX = 900;

export const POLICES: Record<Police, string> = {
  inter: "'Affiche Inter', Arial, sans-serif",
  montserrat: "'Affiche Montserrat', Arial, sans-serif",
  oswald: "'Affiche Oswald', 'Arial Narrow', sans-serif",
  playfair: "'Affiche Playfair', Georgia, serif",
  pacifico: "'Affiche Pacifico', cursive",
};

const COTES = { gauche: 'left', centre: 'center', droite: 'right' };
const HAUTEURS = { haut: 'flex-start', milieu: 'center', bas: 'flex-end' };

interface Dessin {
  zone: Zone;
  element: HTMLElement;
  taille: number | null; // taille réelle du texte, après ajustement
}
interface Etat {
  scene: HTMLElement;
  L: number;
  H: number;
  dessins: Map<string, Dessin>;
}
const etats = new WeakMap<HTMLElement, Etat>();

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

// Retourne la taille réelle de chaque texte. Seules les zones modifiées sont redessinées : une image
// inchangée ne clignote pas. `refaire` oblige à tout mesurer de nouveau (police arrivée après coup).
export function dessinerAffiche(
  cadre: HTMLElement,
  contenu: Pick<Contenu, 'couleur' | 'zones'>,
  largeur: number,
  hauteur: number,
  refaire = false,
): Map<string, number> {
  const format: Format = hauteur > largeur ? 'portrait' : 'paysage';
  const zoom = Math.min(largeur, hauteur) / PETIT_COTE;
  const L = largeur / zoom;
  const H = hauteur / zoom;

  let etat = etats.get(cadre);
  if (!etat) {
    cadre.textContent = '';
    etat = { scene: creer('div', 'scene', cadre), L, H, dessins: new Map() };
    etats.set(cadre, etat);
  }
  const { scene, dessins } = etat;
  const toutMesurer = refaire || etat.L !== L || etat.H !== H;
  etat.L = L;
  etat.H = H;
  scene.style.width = L + 'px';
  scene.style.height = H + 'px';
  scene.style.transform = 'scale(' + zoom + ')';
  scene.style.backgroundColor = contenu.couleur;

  const presentes = new Set(contenu.zones.map((zone) => zone.id));
  dessins.forEach((dessin, id) => {
    if (presentes.has(id)) return;
    dessin.element.remove();
    dessins.delete(id);
  });

  const tailles = new Map<string, number>();
  contenu.zones.forEach((zone, rang) => {
    let dessin = dessins.get(zone.id);
    if (dessin && dessin.zone.type !== zone.type) {
      dessin.element.remove();
      dessin = undefined;
    }
    if (!dessin) {
      const element = creer('div', 'zone zone-' + zone.type, scene);
      dessin = { zone, element, taille: null };
      dessins.set(zone.id, dessin);
      dessinerZone(dessin, format, L, H);
    } else if (toutMesurer || dessin.zone !== zone) {
      dessin.zone = zone;
      dessinerZone(dessin, format, L, H);
    }
    dessin.element.style.zIndex = String(rang);
    if (dessin.taille !== null) tailles.set(zone.id, dessin.taille);
  });
  return tailles;
}

export function effacerAffiche(cadre: HTMLElement) {
  etats.delete(cadre);
  cadre.textContent = '';
}

function dessinerZone(dessin: Dessin, format: Format, L: number, H: number) {
  const { zone, element } = dessin;
  const { x, y, l, h, rotation } = zone.places[format];
  const style = element.style;
  style.left = (x / 100) * L + 'px';
  style.top = (y / 100) * H + 'px';
  style.width = (l / 100) * L + 'px';
  style.height = (h / 100) * H + 'px';
  style.transform = rotation ? 'rotate(' + rotation + 'deg)' : '';
  style.opacity = String(zone.opacite / 100);
  style.borderRadius = zone.arrondi + 'px';

  if (zone.type === 'texte') dessin.taille = dessinerTexte(element, zone, format, (h / 100) * H);
  else if (zone.type === 'image') dessinerImage(element, zone);
  else if (zone.type === 'forme') {
    style.backgroundColor = zone.couleur;
    if (zone.forme === 'ellipse') style.borderRadius = '50%';
  }
}

function dessinerTexte(element: HTMLElement, zone: ZoneTexte, format: Format, hauteur: number) {
  element.style.backgroundColor = zone.fond ?? 'transparent';
  element.style.alignItems = HAUTEURS[zone.vertical];
  const texte = (element.firstElementChild as HTMLElement) ?? creer('div', 'texte', element);
  texte.textContent = zone.texte;
  const style = texte.style;
  style.color = zone.couleur;
  style.fontFamily = POLICES[zone.police] ?? POLICES.inter;
  style.fontWeight = zone.gras ? '700' : '400';
  style.fontStyle = zone.italique ? 'italic' : 'normal';
  style.textAlign = COTES[zone.alignement];

  // Le texte ne sort jamais de sa zone : on cherche la plus grande taille qui tient.
  const tient = (taille: number) => {
    style.fontSize = taille + 'px';
    return texte.offsetHeight <= hauteur + 1 && texte.scrollWidth <= texte.clientWidth;
  };
  const voulue = zone.tailles ? zone.tailles[format] : Math.min(TAILLE_MAX, Math.floor(hauteur));
  if (tient(voulue)) return voulue;
  let bonne = TAILLE_MIN;
  let trop = Math.max(voulue, TAILLE_MIN + 1);
  while (trop - bonne > 1) {
    const milieu = Math.floor((bonne + trop) / 2);
    if (tient(milieu)) bonne = milieu;
    else trop = milieu;
  }
  style.fontSize = bonne + 'px';
  return bonne;
}

function dessinerImage(element: HTMLElement, zone: ZoneImage) {
  const couches = zone.ajustement === 'floue' ? ['image-fond', 'image-entiere'] : ['image-entiere'];
  while (element.children.length > couches.length) element.lastElementChild!.remove();
  while (element.children.length < couches.length) creer('img', '', element).alt = '';
  couches.forEach((classe, i) => {
    const image = element.children[i] as HTMLImageElement;
    image.className = zone.ajustement === 'remplir' ? 'image-remplie' : classe;
    if (image.getAttribute('src') !== zone.image) image.src = zone.image;
  });
}
