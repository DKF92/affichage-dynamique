import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { catchError, firstValueFrom, map, of, retry } from 'rxjs';
import type { Contenu, Format, Position } from '../../../commun/contenu';
import { Apercu } from './apercu';
import { ContenuService, type Saisie } from './contenu.service';
import { DirectService } from './direct.service';
import { preparerImage } from './preparer-image';

const PLACE_PROPOSEE: Contenu['positions'] = { portrait: null, paysage: null };

// Même contenu = même texte, quel que soit l'ordre des champs reçus.
const empreinte = ({ titre, message, couleur, image, positions }: Saisie) =>
  JSON.stringify([
    titre,
    message,
    couleur,
    image,
    ...[positions.portrait, positions.paysage].map((p) => p && [p.x, p.y]),
  ]);

@Component({
  selector: 'app-root',
  imports: [ReactiveFormsModule, Apercu],
  templateUrl: './app.html',
})
export class App {
  private readonly contenus = inject(ContenuService);
  protected readonly direct = inject(DirectService);

  protected readonly formulaire = new FormGroup({
    titre: new FormControl('', { nonNullable: true }),
    message: new FormControl('', { nonNullable: true }),
    couleur: new FormControl('#14532d', { nonNullable: true }),
  });
  private readonly champs = toSignal(
    this.formulaire.valueChanges.pipe(map(() => this.formulaire.getRawValue())),
    { initialValue: this.formulaire.getRawValue() },
  );
  protected readonly image = signal<string | null>(null);
  private readonly positions = signal(PLACE_PROPOSEE);

  protected readonly saisie = computed<Saisie>(() => {
    const { titre, message, couleur } = this.champs();
    return {
      titre: titre.trim(),
      message: message.trim(),
      couleur,
      image: this.image(),
      positions: this.positions(),
    };
  });

  // Contenu à partir duquel la personne écrit.
  private readonly depart = signal<Contenu | null>(null);
  private readonly modifie = computed(() => {
    const depart = this.depart();
    return depart !== null && empreinte(this.saisie()) !== empreinte(depart);
  });
  private readonly enRetard = computed(() => {
    const affiche = this.direct.contenu();
    return affiche !== null && affiche.version !== this.depart()?.version;
  });

  protected readonly envoi = signal(false);
  protected readonly retour = signal('');
  protected readonly autreVersion = computed(
    () => this.enRetard() && this.modifie() && !this.envoi(),
  );
  protected readonly adresses = toSignal(
    this.contenus.adresses().pipe(
      retry({ count: 10, delay: 2000 }), // le serveur peut démarrer après la page
      catchError(() => of<string[]>([])),
    ),
    { initialValue: [] },
  );

  constructor() {
    // Un autre poste a validé : on suit, sauf si une saisie est en cours.
    effect(() => {
      if (this.enRetard() && !this.modifie() && !this.envoi()) {
        untracked(() => this.reprendre());
      }
    });
  }

  protected reprendre() {
    const contenu = this.direct.contenu();
    if (!contenu) return;
    const { titre, message, couleur } = contenu;
    this.formulaire.setValue({ titre, message, couleur });
    this.image.set(contenu.image);
    this.positions.set(contenu.positions);
    this.depart.set(contenu);
  }

  protected async choisirImage(champ: HTMLInputElement) {
    const fichier = champ.files?.[0];
    champ.value = ''; // permet de choisir deux fois de suite le même fichier
    if (!fichier) return;
    try {
      this.image.set(await preparerImage(fichier));
      this.retour.set('');
    } catch {
      this.retour.set('Cette image ne peut pas être lue. Essayez un fichier JPG ou PNG.');
    }
  }

  protected deplacer(format: Format, position: Position) {
    this.positions.update((positions) => ({ ...positions, [format]: position }));
  }

  protected replacer() {
    this.positions.set(PLACE_PROPOSEE);
  }

  protected async valider() {
    if (this.envoi()) return;
    const envoyee = this.saisie();
    this.envoi.set(true);
    this.retour.set('Envoi…');
    try {
      const { contenu, ecrans } = await firstValueFrom(this.contenus.valider(envoyee));
      const affiche = this.direct.contenu();
      if (!affiche || contenu.version > affiche.version) this.direct.contenu.set(contenu);
      // Si la personne a continué à écrire pendant l'envoi, sa nouvelle saisie est conservée.
      if (empreinte(this.saisie()) === empreinte(envoyee)) this.reprendre();
      else this.depart.set(contenu);
      this.retour.set(
        ecrans === 0
          ? "Enregistré. Aucun écran n'est connecté pour l'instant."
          : `Envoyé à ${ecrans} écran${ecrans > 1 ? 's' : ''}.`,
      );
    } catch (erreur) {
      this.retour.set(this.expliquer(erreur));
    } finally {
      this.envoi.set(false);
    }
  }

  private expliquer(erreur: unknown): string {
    if (erreur instanceof HttpErrorResponse) {
      if (erreur.status === 400) return erreur.error.message;
      if (erreur.status === 413) return 'Image trop lourde.';
      if (erreur.status === 500) return "Le contenu n'a pas pu être enregistré.";
    }
    return "Pas de liaison avec l'application. Votre saisie est conservée, réessayez.";
  }
}
