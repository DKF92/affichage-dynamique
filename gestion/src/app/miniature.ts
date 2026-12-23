import {
  afterNextRender,
  afterRenderEffect,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { dessinerAffiche } from '../../../commun/affiche';
import type { Contenu } from '../../../commun/contenu';

// Ce que montre un écran, en petit. Les vidéos y sont des images fixes. Remplit la place donnée par la page.
@Component({
  selector: 'app-miniature',
  template: '',
  styles:
    ':host { position: relative; display: block; overflow: hidden; background: var(--creux); }',
})
export class Miniature {
  readonly contenu = input.required<Contenu>();
  private readonly cadre = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly taille = signal({ width: 0, height: 0 });

  private readonly polices = signal(0);

  constructor() {
    const destruction = inject(DestroyRef);
    afterNextRender(() => {
      const observateur = new ResizeObserver(([{ contentRect }]) => this.taille.set(contentRect));
      observateur.observe(this.cadre);
      // La taille des textes dépend de la police : on la recalcule quand une police arrive.
      const police = () => this.polices.update((n) => n + 1);
      document.fonts?.addEventListener('loadingdone', police);
      destruction.onDestroy(() => {
        observateur.disconnect();
        document.fonts?.removeEventListener('loadingdone', police);
      });
    });
    afterRenderEffect(() => {
      const { width, height } = this.taille();
      const contenu = this.contenu();
      const refaire = this.polices() > 0;
      if (width) dessinerAffiche(this.cadre, contenu, width, height, refaire, null);
    });
  }
}
