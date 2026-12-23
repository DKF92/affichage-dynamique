import { afterNextRender, Component, ElementRef, input, output, viewChild } from '@angular/core';
import { Icone } from './icone';

// Une fenêtre par-dessus la page. Elle s'ouvre dès qu'elle existe : la placer dans un @if.
@Component({
  selector: 'app-fenetre',
  imports: [Icone],
  template: `
    <dialog
      #boite
      aria-labelledby="fenetre-titre"
      (cancel)="$event.target === boite && annuler($event)"
      (pointerdown)="$event.target === boite && fermer.emit()"
    >
      <div class="contenu">
        <header>
          <h2 id="fenetre-titre">{{ titre() }}</h2>
          <button
            type="button"
            class="bouton discret icone"
            aria-label="Fermer"
            (click)="fermer.emit()"
          >
            <app-icone nom="fermer" />
          </button>
        </header>
        <ng-content />
      </div>
    </dialog>
  `,
  styles: `
    dialog {
      width: min(var(--largeur-fenetre, 460px), calc(100vw - 24px));
      max-height: calc(100dvh - 24px);
      padding: 0;
      overflow-y: auto;
      color: var(--encre);
      background: var(--surface);
      border: 0;
      border-radius: 20px;
      box-shadow: var(--ombre-haute);
    }
    dialog::backdrop {
      background: rgb(10 13 34 / 60%);
      backdrop-filter: blur(6px);
    }
    .contenu {
      padding: 24px;
    }
    header {
      display: flex;
      gap: 12px;
      align-items: flex-start;
      justify-content: space-between;
      margin-bottom: 16px;
    }
    h2 {
      min-width: 0;
      margin: 8px 0 0;
      font-size: 20px;
      overflow-wrap: anywhere;
    }
    header .bouton {
      margin: -4px -8px 0 0;
    }
  `,
})
export class Fenetre {
  readonly titre = input.required<string>();
  readonly fermer = output();
  private readonly boite = viewChild.required<ElementRef<HTMLDialogElement>>('boite');

  constructor() {
    afterNextRender(() => this.boite().nativeElement.showModal());
  }

  protected annuler(e: Event) {
    e.preventDefault(); // c'est la page qui retire la fenêtre
    this.fermer.emit();
  }
}
