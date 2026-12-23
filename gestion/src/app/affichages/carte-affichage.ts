import { Component, computed, inject, input } from '@angular/core';
import type { Affichage } from '../../../../commun/contenu';
import { DirectService } from '../direct.service';
import { Televiseur } from '../televiseur';

// Un affichage en résumé : ce qu'il montre, son nom, ses écrans. Les boutons viennent de la page.
@Component({
  selector: 'app-carte-affichage',
  imports: [Televiseur],
  host: { class: 'carte' },
  template: `
    <div class="piece"><app-televiseur [contenu]="affichage().contenu" /></div>
    <div class="titre">
      <h2>{{ affichage().nom }}</h2>
      <span class="etiquette" [class.vive]="nombre()">{{ ecrans() }}</span>
    </div>
    <ng-content />
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      min-width: 0;
      overflow: hidden;
    }
    .piece {
      margin: -25px -25px 20px;
      padding: 26px 30px 34px;
      overflow: hidden;
    }
    app-televiseur {
      transition: transform 0.35s cubic-bezier(0.2, 0.8, 0.2, 1);
    }
    :host {
      transition:
        translate 0.25s,
        box-shadow 0.25s;
    }
    :host(:hover) {
      box-shadow: var(--ombre-haute);
      translate: 0 -5px;
    }
    :host(:hover) app-televiseur {
      transform: scale(1.04);
    }
    .titre {
      display: grid;
      gap: 8px;
      justify-items: start;
      margin-bottom: 16px;
    }
    h2 {
      min-width: 0;
      margin: 0;
      overflow-wrap: anywhere;
    }
    @media (max-width: 760px) {
      .piece {
        margin: -21px -19px 18px;
      }
    }
  `,
})
export class CarteAffichage {
  private readonly direct = inject(DirectService);
  readonly affichage = input.required<Affichage>();
  protected readonly nombre = computed(() => this.direct.ecrans()[this.affichage().id] ?? 0);
  protected readonly ecrans = computed(() => {
    const n = this.nombre();
    return n ? `${n} écran${n > 1 ? 's' : ''}` : 'Aucun écran';
  });
}
