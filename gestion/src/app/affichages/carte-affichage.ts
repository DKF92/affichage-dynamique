import { Component, computed, inject, input } from '@angular/core';
import type { Affichage } from '../../../../commun/contenu';
import { DirectService } from '../direct.service';
import { Miniature } from '../miniature';

// Un affichage en résumé : ce qu'il montre, son nom, ses écrans. Les boutons viennent de la page.
@Component({
  selector: 'app-carte-affichage',
  imports: [Miniature],
  host: { class: 'carte' },
  template: `
    <app-miniature [contenu]="affichage().contenu" aria-hidden="true" />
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
    app-miniature {
      aspect-ratio: 16 / 9;
      margin: -24px -24px 18px;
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
      app-miniature {
        margin: -20px -18px 16px;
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
