import { computed, Injectable, signal } from '@angular/core';
import type { Contenu } from '../../../../commun/contenu';
import type { Saisie } from '../contenu.service';

const HISTORIQUE_MAX = 100;
const PAUSE = 1000;

// Même contenu = même texte, quel que soit l'ordre des champs (PostgreSQL ne le conserve pas).
const empreinte = ({ couleur, zones }: Saisie) =>
  JSON.stringify({ couleur, zones }, (_, valeur) =>
    valeur && typeof valeur === 'object' && !Array.isArray(valeur)
      ? Object.fromEntries(Object.entries(valeur).sort(([a], [b]) => (a < b ? -1 : 1)))
      : valeur,
  );

// L'affiche en cours de préparation et son historique. Elle survit à un changement de page.
@Injectable({ providedIn: 'root' })
export class Brouillon {
  private readonly etat = signal<Saisie>({ couleur: '#14532d', zones: [] });
  private readonly passe = signal<Saisie[]>([]);
  private readonly futur = signal<Saisie[]>([]);
  private dernier = { groupe: '', instant: 0 };

  readonly saisie = this.etat.asReadonly();
  readonly depart = signal<Contenu | null>(null); // contenu à partir duquel la personne travaille
  readonly modifie = computed(() => {
    const depart = this.depart();
    return depart !== null && empreinte(this.etat()) !== empreinte(depart);
  });
  readonly peutAnnuler = computed(() => this.passe().length > 0);
  readonly peutRetablir = computed(() => this.futur().length > 0);

  // Les modifications d'un même groupe (un glissement, une phrase tapée) s'annulent en une fois.
  modifier(suite: Partial<Saisie>, groupe = '') {
    const maintenant = Date.now();
    const continuer =
      groupe !== '' &&
      groupe === this.dernier.groupe &&
      (groupe.startsWith('geste') || maintenant - this.dernier.instant < PAUSE);
    this.dernier = { groupe, instant: maintenant };
    if (!continuer) {
      const avant = this.etat();
      this.passe.update((passe) => [...passe, avant].slice(-HISTORIQUE_MAX));
    }
    this.futur.set([]);
    this.etat.update((etat) => ({ ...etat, ...suite }));
  }

  annuler() {
    this.voyager(this.passe, this.futur);
  }

  retablir() {
    this.voyager(this.futur, this.passe);
  }

  // Repart d'un contenu validé, sans historique.
  reprendre(contenu: Contenu) {
    this.etat.set({ couleur: contenu.couleur, zones: contenu.zones });
    this.depart.set(contenu);
    this.passe.set([]);
    this.futur.set([]);
    this.dernier = { groupe: '', instant: 0 };
  }

  private voyager(source: typeof this.passe, destination: typeof this.passe) {
    const cible = source().at(-1);
    if (!cible) return;
    const actuel = this.etat();
    source.update((liste) => liste.slice(0, -1));
    destination.update((liste) => [...liste, actuel]);
    this.etat.set(cible);
    this.dernier = { groupe: '', instant: 0 };
  }
}
