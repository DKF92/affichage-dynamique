import type { Format, Place } from '../../../../commun/contenu';

// Calculs de l'éditeur. Les places sont enregistrées en pourcentage, mais les calculs se font en
// points : une rotation ou une proportion n'a de sens que si les deux axes ont la même unité.
export const DIMENSIONS: Record<Format, { L: number; H: number }> = {
  paysage: { L: 1920, H: 1080 },
  portrait: { L: 1080, H: 1920 },
};
const COTE_MIN = 24;
const BORD = 5; // marge conseillée, en pourcentage

export interface Reperes {
  x: number[];
  y: number[];
}
export interface Resultat {
  place: Place;
  reperes: Reperes; // lignes à montrer, en pourcentage
}
export interface Poignee {
  x: -1 | 0 | 1;
  y: -1 | 0 | 1;
}

const borner = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const arrondir = (n: number) => Math.round(n * 100) / 100;

function propre(place: Place): Place {
  // Le centre reste toujours dans l'écran : une zone ne peut pas se perdre à l'extérieur.
  const l = borner(place.l, 0.5, 300);
  const h = borner(place.h, 0.5, 300);
  return {
    x: arrondir(borner(place.x, -l / 2, 100 - l / 2)),
    y: arrondir(borner(place.y, -h / 2, 100 - h / 2)),
    l: arrondir(l),
    h: arrondir(h),
    rotation: Math.round(place.rotation),
  };
}

// Lignes sur lesquelles une zone vient s'aligner : bords, centre, marges et autres zones.
export function calculerReperes(autres: Place[]): Reperes {
  const reperes: Reperes = {
    x: [0, BORD, 50, 100 - BORD, 100],
    y: [0, BORD, 50, 100 - BORD, 100],
  };
  for (const { x, y, l, h, rotation } of autres) {
    reperes.x.push(x + l / 2);
    reperes.y.push(y + h / 2);
    if (rotation) continue;
    reperes.x.push(x, x + l);
    reperes.y.push(y, y + h);
  }
  return reperes;
}

// Cherche le plus petit décalage qui pose l'un des points sur un repère.
function aligner(points: number[], reperes: number[], seuil: number) {
  let ecart = Infinity;
  for (const point of points) {
    for (const repere of reperes) {
      if (Math.abs(repere - point) < Math.abs(ecart)) ecart = repere - point;
    }
  }
  if (Math.abs(ecart) > seuil) return { ecart: 0, lignes: [] };
  const lignes = reperes.filter((r) => points.some((p) => Math.abs(p + ecart - r) < 0.01));
  return { ecart, lignes: [...new Set(lignes)] };
}

// dx, dy et seuil sont en points.
export function deplacer(
  depart: Place,
  dx: number,
  dy: number,
  format: Format,
  reperes: Reperes = { x: [], y: [] },
  seuil = 0,
): Resultat {
  const { L, H } = DIMENSIONS[format];
  const x = depart.x + (dx / L) * 100;
  const y = depart.y + (dy / H) * 100;
  const { l, h, rotation } = depart;
  const points = (debut: number, taille: number) =>
    rotation ? [debut + taille / 2] : [debut, debut + taille / 2, debut + taille];
  const enX = aligner(points(x, l), reperes.x, (seuil / L) * 100);
  const enY = aligner(points(y, h), reperes.y, (seuil / H) * 100);
  return {
    place: propre({ ...depart, x: x + enX.ecart, y: y + enY.ecart }),
    reperes: { x: enX.lignes, y: enY.lignes },
  };
}

// Tire une poignée. Le côté ou le coin opposé ne bouge pas, même si la zone est tournée.
export function redimensionner(
  depart: Place,
  poignee: Poignee,
  dx: number,
  dy: number,
  format: Format,
  garderProportions: boolean,
  reperes: Reperes = { x: [], y: [] },
  seuil = 0,
): Resultat {
  const { L, H } = DIMENSIONS[format];
  const l = (depart.l / 100) * L;
  const h = (depart.h / 100) * H;
  const lignes: Reperes = { x: [], y: [] };
  const proportions = garderProportions && poignee.x !== 0 && poignee.y !== 0;

  if (!depart.rotation && !proportions) {
    if (poignee.x) {
      const bord = depart.x + (poignee.x > 0 ? depart.l : 0) + (dx / L) * 100;
      const resultat = aligner([bord], reperes.x, (seuil / L) * 100);
      dx += (resultat.ecart / 100) * L;
      lignes.x = resultat.lignes;
    }
    if (poignee.y) {
      const bord = depart.y + (poignee.y > 0 ? depart.h : 0) + (dy / H) * 100;
      const resultat = aligner([bord], reperes.y, (seuil / H) * 100);
      dy += (resultat.ecart / 100) * H;
      lignes.y = resultat.lignes;
    }
  }

  const angle = (depart.rotation * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  let nouveauL = Math.max(COTE_MIN, l + poignee.x * (dx * cos + dy * sin));
  let nouveauH = Math.max(COTE_MIN, h + poignee.y * (dy * cos - dx * sin));
  if (proportions) {
    const facteur = Math.max(nouveauL / l, nouveauH / h, COTE_MIN / Math.min(l, h));
    nouveauL = l * facteur;
    nouveauH = h * facteur;
  }

  // Le centre avance de la moitié de l'agrandissement, dans le sens de la zone.
  const versX = (poignee.x * (nouveauL - l)) / 2;
  const versY = (poignee.y * (nouveauH - h)) / 2;
  const centreX = (depart.x / 100) * L + l / 2 + versX * cos - versY * sin;
  const centreY = (depart.y / 100) * H + h / 2 + versX * sin + versY * cos;
  return {
    place: propre({
      x: ((centreX - nouveauL / 2) / L) * 100,
      y: ((centreY - nouveauH / 2) / H) * 100,
      l: (nouveauL / L) * 100,
      h: (nouveauH / H) * 100,
      rotation: depart.rotation,
    }),
    reperes: lignes,
  };
}

// (x, y) : position du pointeur en points. La poignée de rotation se trouve sous la zone.
export function tourner(
  depart: Place,
  x: number,
  y: number,
  format: Format,
  parPas: boolean,
): Place {
  const { L, H } = DIMENSIONS[format];
  const centreX = ((depart.x + depart.l / 2) / 100) * L;
  const centreY = ((depart.y + depart.h / 2) / 100) * H;
  let degres = (Math.atan2(y - centreY, x - centreX) * 180) / Math.PI - 90;
  if (parPas) degres = Math.round(degres / 15) * 15;
  else {
    const droit = Math.round(degres / 45) * 45;
    if (Math.abs(degres - droit) < 4) degres = droit;
  }
  if (degres <= -180) degres += 360;
  return { ...depart, rotation: Math.round(degres) || 0 };
}

// Zone tracée entre deux points, donnés en pourcentage.
export function tracer(x1: number, y1: number, x2: number, y2: number): Place {
  [x1, y1, x2, y2] = [x1, y1, x2, y2].map((n) => borner(n, 0, 100));
  return propre({
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    l: Math.abs(x2 - x1),
    h: Math.abs(y2 - y1),
    rotation: 0,
  });
}
