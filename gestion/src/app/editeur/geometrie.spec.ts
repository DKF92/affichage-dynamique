import type { Place } from '../../../../commun/contenu';
import { calculerReperes, deplacer, redimensionner, tourner, tracer } from './geometrie';

const place = (x: number, y: number, l: number, h: number, rotation = 0): Place => ({
  x,
  y,
  l,
  h,
  rotation,
});

describe('Déplacer', () => {
  it('convertit les points selon le format', () => {
    expect(deplacer(place(10, 10, 20, 20), 192, 108, 'paysage').place).toMatchObject({
      x: 20,
      y: 20,
    });
    expect(deplacer(place(10, 10, 20, 20), 108, 192, 'portrait').place).toMatchObject({
      x: 20,
      y: 20,
    });
  });

  it("s'aligne sur le centre de l'écran et le signale", () => {
    const resultat = deplacer(place(39, 10, 20, 20), 10, 0, 'paysage', calculerReperes([]), 15);
    expect(resultat.place.x).toBe(40);
    expect(resultat.reperes.x).toContain(50);
  });

  it("garde toujours le centre de la zone dans l'écran", () => {
    expect(deplacer(place(10, 10, 20, 20), 9999, -9999, 'paysage').place).toMatchObject({
      x: 90,
      y: -10,
    });
  });
});

describe('Redimensionner', () => {
  it('laisse le coin opposé en place', () => {
    const { place: p } = redimensionner(
      place(20, 20, 40, 40),
      { x: -1, y: -1 },
      192,
      108,
      'paysage',
      false,
    );
    expect(p).toMatchObject({ x: 30, y: 30, l: 30, h: 30 });
  });

  it('conserve les proportions au coin', () => {
    const { place: p } = redimensionner(
      place(10, 10, 20, 40),
      { x: 1, y: 1 },
      384,
      0,
      'paysage',
      true,
    );
    expect(p.l / p.h).toBeCloseTo(0.5);
    expect(p).toMatchObject({ x: 10, y: 10, l: 40 });
  });

  it('laisse le côté opposé en place quand la zone est tournée', () => {
    // Zone de 200 × 100 points tournée d'un quart de tour : son côté droit est en bas.
    const depart = place(
      (400 / 1920) * 100,
      (400 / 1080) * 100,
      (200 / 1920) * 100,
      (100 / 1080) * 100,
      90,
    );
    const { place: p } = redimensionner(depart, { x: 1, y: 0 }, 0, 100, 'paysage', false);
    expect((p.l / 100) * 1920).toBeCloseTo(300, 0);
    // Le haut, à 350 points, n'a pas bougé : centre à 350 + 300 / 2.
    expect(((p.y + p.h / 2) / 100) * 1080).toBeCloseTo(500, 0);
    expect(((p.x + p.l / 2) / 100) * 1920).toBeCloseTo(500, 0);
  });

  it('ne se retourne pas quand on tire trop loin', () => {
    const { place: p } = redimensionner(
      place(20, 20, 40, 40),
      { x: 1, y: 1 },
      -5000,
      -5000,
      'paysage',
      false,
    );
    expect(p.l).toBeGreaterThan(0);
    expect(p).toMatchObject({ x: 20, y: 20 });
  });
});

it('tourne autour du centre et se cale sur les angles droits', () => {
  const depart = place(40, 40, 20, 20);
  expect(tourner(depart, 960, 900, 'paysage', false).rotation).toBe(0);
  expect(tourner(depart, 500, 545, 'paysage', false).rotation).toBe(90);
  expect(tourner(depart, 960, 100, 'paysage', false).rotation).toBe(180);
});

it("trace une zone dans n'importe quel sens, sans sortir de l'écran", () => {
  expect(tracer(80, 90, 20, 120)).toEqual(place(20, 90, 60, 10));
});
