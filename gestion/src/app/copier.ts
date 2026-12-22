import { Component, ElementRef, input, signal, viewChild } from '@angular/core';
import { Icone } from './icone';

// Une adresse à transmettre, avec un bouton pour la copier.
@Component({
  selector: 'app-copier',
  imports: [Icone],
  template: `
    <input #champ readonly [value]="texte()" [attr.aria-label]="nom()" (focus)="champ.select()" />
    <button type="button" class="bouton" (click)="copier()">
      <app-icone [nom]="copie() ? 'coche' : 'copier'" />{{ copie() ? 'Copié' : 'Copier' }}
    </button>
  `,
  styles: `
    :host {
      display: flex;
      gap: 8px;
    }
    input {
      flex: 1;
      min-width: 0;
      font-size: 15px;
      font-weight: 500;
      text-overflow: ellipsis;
    }
    .bouton {
      min-width: 116px;
    }
  `,
})
export class Copier {
  readonly texte = input.required<string>();
  readonly nom = input.required<string>();
  protected readonly copie = signal(false);
  private readonly champ = viewChild.required<ElementRef<HTMLInputElement>>('champ');

  protected async copier() {
    try {
      // Absent en http, donc sur le réseau local : on utilise alors l'ancienne méthode.
      if (navigator.clipboard) await navigator.clipboard.writeText(this.texte());
      else {
        this.champ().nativeElement.select();
        if (!document.execCommand('copy')) return;
      }
      this.copie.set(true);
      setTimeout(() => this.copie.set(false), 2000);
    } catch {
      this.champ().nativeElement.select(); // reste à faire Ctrl + C
    }
  }
}
