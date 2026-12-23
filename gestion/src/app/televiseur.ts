import { Component, input } from '@angular/core';
import type { Contenu, Format } from '../../../commun/contenu';
import { Miniature } from './miniature';

// Un téléviseur allumé : l'affiche dans son cadre, et sa lumière sur ce qui l'entoure. À poser sur un
// fond sombre (classe `piece` de styles.css). La lumière est l'affiche elle-même, très floue.
@Component({
  selector: 'app-televiseur',
  imports: [Miniature],
  host: { 'aria-hidden': 'true', '[class]': 'format()' },
  template: `
    <app-miniature class="lumiere" [contenu]="contenu()" />
    <div class="cadre"><app-miniature [contenu]="contenu()" /></div>
  `,
  styles: `
    :host {
      position: relative;
      display: block;
      aspect-ratio: 16 / 9;
      --bord: 5px;
    }
    :host(.portrait) {
      aspect-ratio: 9 / 16;
    }
    .lumiere {
      position: absolute;
      inset: 2%;
      opacity: 0.75;
      filter: blur(var(--portee, 42px)) saturate(1.7);
      pointer-events: none;
    }
    .cadre {
      position: absolute;
      inset: 0;
      padding: var(--bord);
      background: linear-gradient(160deg, #596080, #1b1f36 18%, #06070f 70%, #2b304c);
      border-radius: calc(var(--bord) * 2);
      box-shadow:
        0 1px 0 rgb(255 255 255 / 22%) inset,
        0 18px 34px -10px rgb(0 0 0 / 70%);
    }
    .cadre app-miniature {
      height: 100%;
      background: #000;
      border-radius: var(--bord);
    }
    /* Reflet sur la vitre */
    .cadre::after {
      content: '';
      position: absolute;
      inset: var(--bord);
      background: linear-gradient(115deg, rgb(255 255 255 / 16%), transparent 32%);
      border-radius: var(--bord);
      pointer-events: none;
    }
  `,
})
export class Televiseur {
  readonly contenu = input.required<Contenu>();
  readonly format = input<Format>('paysage');
}
