import {
  afterNextRender,
  afterRenderEffect,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { dessinerAffiche, placerBloc } from '../../../../commun/affiche';
import type { Format, Position } from '../../../../commun/contenu';
import type { Saisie } from '../contenu.service';

// Aperçu d'un format. Il est dessiné par le même code que les écrans.
@Component({
  selector: 'app-apercu',
  host: { '[class]': 'format()' },
  template: `
    <h2>{{ format() === 'portrait' ? 'Portrait' : 'Paysage' }}</h2>
    <div #cadre class="cadre"></div>
    @if (!lisible()) {
      <p class="alerte">Texte trop long : il sera difficile à lire de loin.</p>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    h2 {
      margin: 0 0 4px;
      font-size: 16px;
    }
    .cadre {
      position: relative;
      overflow: hidden;
      aspect-ratio: 16 / 9;
      background: #000;
    }
    :host(.portrait) .cadre {
      aspect-ratio: 9 / 16;
    }
    .alerte {
      margin: 6px 0 0;
      color: #b45309;
      font-weight: 600;
    }
  `,
})
export class Apercu {
  readonly format = input.required<Format>();
  readonly saisie = input.required<Saisie>();
  readonly deplace = output<Position>();

  protected readonly lisible = signal(true);
  private readonly cadre = viewChild.required<ElementRef<HTMLElement>>('cadre');
  private readonly taille = signal({ largeur: 0, hauteur: 0 });

  constructor() {
    const destruction = inject(DestroyRef);
    afterNextRender(() => {
      const observateur = new ResizeObserver(([{ contentRect }]) =>
        this.taille.set({ largeur: contentRect.width, hauteur: contentRect.height }),
      );
      observateur.observe(this.cadre().nativeElement);
      destruction.onDestroy(() => observateur.disconnect());
    });

    afterRenderEffect(() => {
      const { largeur, hauteur } = this.taille();
      const saisie = this.saisie();
      if (!largeur) return;
      const affiche = dessinerAffiche(this.cadre().nativeElement, saisie, largeur, hauteur);
      this.lisible.set(affiche.lisible);
      if (affiche.bloc) this.rendreDeplacable(affiche.bloc, largeur);
    });
  }

  private rendreDeplacable(bloc: HTMLElement, largeur: number) {
    const scene = bloc.parentElement!;
    bloc.style.cursor = 'move';
    bloc.style.touchAction = 'none';
    bloc.style.userSelect = 'none';
    bloc.onpointerdown = (depart) => {
      depart.preventDefault();
      bloc.setPointerCapture(depart.pointerId);
      const L = scene.offsetWidth;
      const H = scene.offsetHeight;
      const zoom = largeur / L;
      const x = bloc.offsetLeft + bloc.offsetWidth / 2;
      const y = bloc.offsetTop + bloc.offsetHeight / 2;
      const pourcent = (n: number, total: number) => Math.max(0, Math.min(100, (n / total) * 100));
      let position: Position = null;

      bloc.onpointermove = (e) => {
        position = {
          x: pourcent(x + (e.clientX - depart.clientX) / zoom, L),
          y: pourcent(y + (e.clientY - depart.clientY) / zoom, H),
        };
        placerBloc(bloc, position, L, H);
      };
      bloc.onpointerup = bloc.onpointercancel = () => {
        bloc.onpointermove = null;
        if (position) this.deplace.emit(position);
      };
    };
  }
}
