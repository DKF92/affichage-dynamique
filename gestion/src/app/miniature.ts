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

// Ce que montre un écran, en petit. Remplit la place donnée par la page.
@Component({
  selector: 'app-miniature',
  template: '',
  styles: ':host { position: relative; display: block; overflow: hidden; background: #000; }',
})
export class Miniature {
  readonly contenu = input.required<Contenu>();
  private readonly cadre = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly taille = signal({ width: 0, height: 0 });

  constructor() {
    const destruction = inject(DestroyRef);
    afterNextRender(() => {
      const observateur = new ResizeObserver(([{ contentRect }]) => this.taille.set(contentRect));
      observateur.observe(this.cadre);
      destruction.onDestroy(() => observateur.disconnect());
    });
    afterRenderEffect(() => {
      const { width, height } = this.taille();
      const contenu = this.contenu();
      if (width) dessinerAffiche(this.cadre, contenu, width, height);
    });
  }
}
