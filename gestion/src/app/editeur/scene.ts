import {
  afterNextRender,
  afterRenderEffect,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { dessinerAffiche, TAILLE_LISIBLE } from '../../../../commun/affiche';
import type { Format, Place, Zone } from '../../../../commun/contenu';
import type { Saisie } from '../contenu.service';
import {
  calculerReperes,
  deplacer,
  DIMENSIONS,
  type Poignee,
  redimensionner,
  type Reperes,
  type Resultat,
  tourner,
  tracer,
} from './geometrie';
import { Icone } from '../icone';
import { nommer } from './zones';

const SANS_REPERE: Reperes = { x: [], y: [] };
const AIMANT = 7; // distance d'alignement automatique, en pixels
const JEU = 3; // un clic qui bouge moins que ça n'est pas un déplacement

const COINS: Poignee[] = [
  { x: -1, y: -1 },
  { x: 1, y: -1 },
  { x: 1, y: 1 },
  { x: -1, y: 1 },
];
const COTES: Poignee[] = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];

interface Point {
  x: number; // en points de l'affiche
  y: number;
}

let numeroGeste = 0;

// Un format de l'affiche. En dessous, le dessin est fait par le même code que les écrans ;
// au-dessus, des zones invisibles reçoivent la souris ou le doigt.
@Component({
  selector: 'app-scene',
  imports: [Icone],
  host: { '[class]': 'format()', '[class.active]': 'active()' },
  templateUrl: './scene.html',
  styleUrl: './scene.css',
})
export class Scene {
  readonly format = input.required<Format>();
  readonly saisie = input.required<Saisie>();
  readonly selection = input<string | null>(null);
  readonly active = input(false);
  readonly dessiner = input(false);

  readonly choisir = output<string | null>();
  readonly placer = output<{ id: string; place: Place; groupe: string }>();
  readonly dessinee = output<Place>();
  readonly editer = output<void>();
  readonly tailles = output<Map<string, number>>();

  protected readonly nommer = nommer;
  protected readonly choisie = computed(() =>
    this.saisie().zones.find((zone) => zone.id === this.selection()),
  );
  protected readonly reperes = signal(SANS_REPERE);
  protected readonly trace = signal<Place | null>(null);
  protected readonly illisible = signal(false);
  protected readonly poignees = computed(() => {
    const place = this.choisie()?.places[this.format()];
    const { largeur, hauteur } = this.taille();
    if (!place) return [];
    const petite = Math.min((place.l * largeur) / 100, (place.h * hauteur) / 100) < 44;
    return petite ? COINS : [...COINS, ...COTES];
  });

  private readonly plan = viewChild.required<ElementRef<HTMLElement>>('plan');
  private readonly cadre = viewChild.required<ElementRef<HTMLElement>>('cadre');
  private readonly taille = signal({ largeur: 0, hauteur: 0 });
  private readonly polices = signal(0);
  private policesMesurees = 0;
  // Ce que fait le geste en cours à chaque mouvement, et à la fin.
  private geste: { bouger(e: PointerEvent): void; finir?(): void } | null = null;

  private toucheTraitee = false; // l'appui en cours a déjà lancé un geste

  constructor() {
    const destruction = inject(DestroyRef);
    afterNextRender(() => {
      const observateur = new ResizeObserver(([{ contentRect }]) =>
        this.taille.set({ largeur: contentRect.width, hauteur: contentRect.height }),
      );
      observateur.observe(this.cadre().nativeElement);
      // La taille des textes dépend de la police : on la recalcule quand une police arrive.
      const police = () => this.polices.update((n) => n + 1);
      document.fonts?.addEventListener('loadingdone', police);
      destruction.onDestroy(() => {
        observateur.disconnect();
        document.fonts?.removeEventListener('loadingdone', police);
      });
    });

    afterRenderEffect(() => {
      const { largeur, hauteur } = this.taille();
      const saisie = this.saisie();
      const polices = this.polices();
      if (!largeur) return;
      const cadre = this.cadre().nativeElement;
      const refaire = polices !== this.policesMesurees;
      this.policesMesurees = polices;
      const tailles = dessinerAffiche(cadre, saisie, largeur, hauteur, refaire);
      this.illisible.set(
        saisie.zones.some(
          (zone) =>
            zone.type === 'texte' && zone.texte.trim() && tailles.get(zone.id)! < TAILLE_LISIBLE,
        ),
      );
      this.tailles.emit(tailles);
    });
  }

  protected commencer(e: PointerEvent) {
    if (e.button !== 0 || this.geste) return;
    this.toucheTraitee = false;
    const cible = e.target as HTMLElement;
    const depart = this.point(e);
    const poignee = cible.closest<HTMLElement>('[data-poignee]')?.dataset['poignee'];
    const id = cible.closest<HTMLElement>('[data-zone]')?.dataset['zone'];
    const choisie = this.choisie();

    if (this.dessiner()) this.geste = this.gesteTracer(depart);
    else if (poignee && choisie) this.geste = this.gestePoignee(choisie, poignee, depart);
    else {
      const zone = this.saisie().zones.find((z) => z.id === id);
      const dejaChoisie = zone !== undefined && zone.id === this.selection() && this.active();
      // Au doigt, un premier appui choisit la zone : glisser fait d'abord défiler la page.
      if (e.pointerType === 'touch' && !dejaChoisie) return;
      this.choisir.emit(zone?.id ?? null);
      if (!zone) return;
      // Un fond plein écran ne part pas au premier glissement : il faut d'abord le choisir.
      const { l, h } = zone.places[this.format()];
      if (!dejaChoisie && l >= 95 && h >= 95) return;
      this.geste = this.gesteDeplacer(zone, depart);
    }
    this.toucheTraitee = true;
    this.plan().nativeElement.setPointerCapture(e.pointerId);
  }

  protected bouger(e: PointerEvent) {
    this.geste?.bouger(e);
  }

  protected finir(termine: boolean) {
    const geste = this.geste;
    this.geste = null;
    if (termine) geste?.finir?.();
    this.trace.set(null);
    this.reperes.set(SANS_REPERE);
  }

  // Appui au doigt (sans glissement).
  protected toucher(e: MouseEvent) {
    if ((e as PointerEvent).pointerType !== 'touch' || this.toucheTraitee) return;
    const cible = e.target as HTMLElement;
    this.choisir.emit(cible.closest<HTMLElement>('[data-zone]')?.dataset['zone'] ?? null);
  }

  private gesteTracer(depart: Point) {
    const { L, H } = DIMENSIONS[this.format()];
    const versPourcent = (p: Point): [number, number] => [(p.x / L) * 100, (p.y / H) * 100];
    return {
      bouger: (e: PointerEvent) =>
        this.trace.set(tracer(...versPourcent(depart), ...versPourcent(this.point(e)))),
      finir: () => {
        const trace = this.trace();
        if (trace && trace.l > 2 && trace.h > 2) this.dessinee.emit(trace);
      },
    };
  }

  private gesteDeplacer(zone: Zone, depart: Point) {
    const format = this.format();
    return this.gesteModifier(zone, depart, (dx, dy, reperes, seuil) =>
      deplacer(zone.places[format], dx, dy, format, reperes, seuil),
    );
  }

  private gestePoignee(zone: Zone, nom: string, depart: Point) {
    const format = this.format();
    const place = zone.places[format];
    if (nom === 'rotation') {
      return this.gesteModifier(zone, depart, (_dx, _dy, _reperes, _seuil, e) => {
        const { x, y } = this.point(e);
        return { place: tourner(place, x, y, format, e.shiftKey), reperes: SANS_REPERE };
      });
    }
    const [x, y] = nom.split(',').map(Number) as [Poignee['x'], Poignee['y']];
    return this.gesteModifier(zone, depart, (dx, dy, reperes, seuil, e) => {
      // Une image ou une vidéo garde ses proportions ; Maj inverse ce choix, comme dans les logiciels de dessin.
      const proportions = (zone.type === 'image' || zone.type === 'video') !== e.shiftKey;
      return redimensionner(place, { x, y }, dx, dy, format, proportions, reperes, seuil);
    });
  }

  private gesteModifier(
    zone: Zone,
    depart: Point,
    calculer: (
      dx: number,
      dy: number,
      reperes: Reperes,
      seuil: number,
      e: PointerEvent,
    ) => Resultat,
  ) {
    const format = this.format();
    const groupe = 'geste-' + ++numeroGeste;
    const autres = this.saisie().zones.filter((z) => z.id !== zone.id);
    const reperes = calculerReperes(autres.map((z) => z.places[format]));
    let parti = false;
    return {
      bouger: (e: PointerEvent) => {
        const { x, y } = this.point(e);
        const pixel = this.pointsParPixel();
        parti ||= Math.hypot(x - depart.x, y - depart.y) > JEU * pixel;
        if (!parti) return;
        const libre = e.ctrlKey || e.metaKey; // Ctrl : placer sans alignement automatique
        const resultat = calculer(
          x - depart.x,
          y - depart.y,
          libre ? SANS_REPERE : reperes,
          AIMANT * pixel,
          e,
        );
        this.reperes.set(resultat.reperes);
        this.placer.emit({ id: zone.id, place: resultat.place, groupe });
      },
    };
  }

  private pointsParPixel() {
    return DIMENSIONS[this.format()].L / this.plan().nativeElement.getBoundingClientRect().width;
  }

  private point(e: PointerEvent): Point {
    const { left, top } = this.plan().nativeElement.getBoundingClientRect();
    const pixel = this.pointsParPixel();
    return { x: (e.clientX - left) * pixel, y: (e.clientY - top) * pixel };
  }
}
