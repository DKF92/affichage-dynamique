import {
  Component,
  effect,
  ElementRef,
  inject,
  Injectable,
  signal,
  viewChild,
} from '@angular/core';

export interface Question {
  titre: string;
  texte?: string;
  action: string; // ce que fait le bouton : « Retirer », « Quitter »
  danger?: boolean;
}

// Remplace confirm() du navigateur : if (await confirmation.demander({ … })) …
@Injectable({ providedIn: 'root' })
export class Confirmation {
  readonly question = signal<Question | null>(null);
  private repondre: ((oui: boolean) => void) | null = null;

  demander(question: Question): Promise<boolean> {
    this.fermer(false); // une seule question à la fois
    this.question.set(question);
    return new Promise((repondre) => (this.repondre = repondre));
  }

  fermer(oui: boolean) {
    const repondre = this.repondre;
    this.repondre = null;
    this.question.set(null);
    repondre?.(oui);
  }
}

// La boîte de dialogue, posée une seule fois à la racine de l'application.
@Component({
  selector: 'app-confirmation',
  template: `
    <dialog
      #boite
      aria-labelledby="question-titre"
      (cancel)="$event.preventDefault(); confirmation.fermer(false)"
      (click)="$event.target === boite && confirmation.fermer(false)"
      (keydown)="$event.stopPropagation()"
    >
      @if (confirmation.question(); as q) {
        <div class="contenu">
          <h2 id="question-titre">{{ q.titre }}</h2>
          @if (q.texte) {
            <p>{{ q.texte }}</p>
          }
          <div class="choix">
            <button type="button" class="bouton" (click)="confirmation.fermer(false)">
              Annuler
            </button>
            <button
              type="button"
              class="bouton principal"
              [class.danger]="q.danger"
              (click)="confirmation.fermer(true)"
            >
              {{ q.action }}
            </button>
          </div>
        </div>
      }
    </dialog>
  `,
  styles: `
    dialog {
      width: min(440px, calc(100vw - 32px));
      padding: 0;
      color: var(--encre);
      background: var(--surface);
      border: 0;
      border-radius: 20px;
      box-shadow: var(--ombre-haute);
    }
    dialog[open] {
      animation: arriver 0.16s ease-out;
    }
    dialog::backdrop {
      background: rgb(10 13 34 / 60%);
      backdrop-filter: blur(6px);
    }
    .contenu {
      padding: 26px;
    }
    h2 {
      font-size: 20px;
    }
    p {
      margin: 8px 0 0;
      color: var(--encre-douce);
    }
    .choix {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      justify-content: flex-end;
      margin-top: 24px;
    }
    @keyframes arriver {
      from {
        opacity: 0;
        translate: 0 8px;
      }
    }
  `,
})
export class BoiteConfirmation {
  protected readonly confirmation = inject(Confirmation);
  private readonly boite = viewChild.required<ElementRef<HTMLDialogElement>>('boite');

  constructor() {
    effect(() => {
      const boite = this.boite().nativeElement;
      if (this.confirmation.question()) {
        if (!boite.open) boite.showModal();
      } else if (boite.open) boite.close();
    });
  }
}
