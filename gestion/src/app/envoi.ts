import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';

export function expliquer(erreur: unknown): string {
  if (erreur instanceof HttpErrorResponse) {
    if (erreur.status >= 400 && erreur.status < 500 && erreur.error?.message) {
      return erreur.error.message;
    }
    if (erreur.status === 500) return "L'opération a échoué. Réessayez.";
  }
  return "Pas de liaison avec l'application. Réessayez dans un instant.";
}

// Suit l'envoi d'un formulaire : en cours, réussi ou refusé.
export class Envoi {
  readonly enCours = signal(false);
  readonly erreur = signal('');
  readonly succes = signal('');

  async lancer(action: () => Promise<string | void>): Promise<boolean> {
    if (this.enCours()) return false;
    this.enCours.set(true);
    this.erreur.set('');
    this.succes.set('');
    try {
      this.succes.set((await action()) || '');
      return true;
    } catch (erreur) {
      this.erreur.set(expliquer(erreur));
      return false;
    } finally {
      this.enCours.set(false);
    }
  }
}
