import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  type Format,
  FORMATS,
  type Place,
  type Zone,
  type ZoneImage,
} from '../../../../commun/contenu';
import { ContenuService } from '../contenu.service';
import { DirectService } from '../direct.service';
import { Icone } from '../icone';
import { preparerImage } from './preparer-image';
import { Brouillon } from './brouillon';
import { deplacer } from './geometrie';
import { type Action, Reglages } from './reglages';
import { Scene } from './scene';
import {
  creerForme,
  creerImage,
  creerTexte,
  dupliquer,
  nommer,
  placesImage,
  placesTexte,
  PLEIN_ECRAN,
} from './zones';

const ZONES_MAX = 50;

// L'éditeur : composer une affiche avec des zones, puis « Valider » pour l'envoyer aux écrans.
@Component({
  selector: 'app-editeur',
  imports: [Scene, Reglages, Icone, RouterLink],
  providers: [Brouillon],
  templateUrl: './editeur.html',
  styleUrl: './editeur.css',
  host: {
    '(document:keydown)': 'clavier($event)',
    '(window:beforeunload)': 'avantDepart($event)',
  },
})
export class Editeur {
  private readonly contenus = inject(ContenuService);
  private readonly direct = inject(DirectService);
  protected readonly brouillon = inject(Brouillon);

  readonly id = input.required<string>(); // vient de l'adresse : /affichages/:id
  protected readonly affichage = computed(() =>
    this.direct.affichages()?.find((a) => a.id === this.id()),
  );
  protected readonly introuvable = computed(
    () => this.direct.affichages() !== null && !this.affichage(),
  );

  protected readonly formats = FORMATS;
  protected readonly nommer = nommer;
  protected readonly saisie = this.brouillon.saisie;
  readonly modifie = this.brouillon.modifie; // lu par la route avant de quitter la page
  protected readonly selection = signal<string | null>(null);
  protected readonly formatActif = signal<Format>('paysage');
  protected readonly dessiner = signal(false);
  protected readonly tailles = signal<Record<Format, Map<string, number>>>({
    paysage: new Map(),
    portrait: new Map(),
  });
  protected readonly choisie = computed(() =>
    this.saisie().zones.find((zone) => zone.id === this.selection()),
  );
  // La liste se lit comme une pile : l'élément du dessus en premier.
  protected readonly pile = computed(() => [...this.saisie().zones].reverse());

  protected readonly occupe = signal(false); // une image est en cours d'ajout
  protected readonly envoi = signal(false);
  protected readonly retour = signal('');
  private readonly enRetard = computed(() => {
    const affiche = this.affichage()?.contenu;
    return affiche !== undefined && affiche.version !== this.brouillon.depart()?.version;
  });
  protected readonly autreVersion = computed(
    () => this.enRetard() && this.brouillon.modifie() && !this.envoi(),
  );

  private readonly reglages = viewChild(Reglages);
  private readonly fichiers = viewChild.required<ElementRef<HTMLInputElement>>('fichiers');
  private imagePour: string | null = null; // zone qui attend une image

  constructor() {
    // Une autre adresse peut réutiliser cette page : on repart alors de l'autre affichage.
    effect(() => {
      this.id();
      untracked(() => {
        this.selection.set(null);
        this.reprendre();
      });
    });
    // Un autre poste a validé : on suit, sauf si une affiche est en préparation.
    effect(() => {
      if (this.enRetard() && !this.brouillon.modifie() && !this.envoi()) {
        untracked(() => this.reprendre());
      }
    });
  }

  protected reprendre() {
    const contenu = this.affichage()?.contenu;
    if (contenu) this.brouillon.reprendre(contenu);
  }

  // --- Ajouter ---

  protected ajouterTexte() {
    const { zones, couleur } = this.saisie();
    if (this.ajouter(creerTexte(placesTexte(zones.length), couleur))) this.ecrire();
  }

  // Une zone tracée dans un format prend la même place, en proportion, dans l'autre.
  protected zoneDessinee(format: Format, place: Place) {
    this.dessiner.set(false);
    this.formatActif.set(format);
    this.ajouter(creerForme({ paysage: place, portrait: place }));
  }

  private ajouter(zone: Zone): boolean {
    const { zones } = this.saisie();
    if (zones.length >= ZONES_MAX) {
      this.retour.set(`Une affiche contient ${ZONES_MAX} éléments au maximum.`);
      return false;
    }
    this.changer({ zones: [...zones, zone] });
    this.selection.set(zone.id);
    this.dessiner.set(false);
    return true;
  }

  protected choisirImages(pour: string | null = null) {
    this.imagePour = pour;
    const champ = this.fichiers().nativeElement;
    champ.multiple = pour === null;
    champ.click();
  }

  protected imagesChoisies() {
    const champ = this.fichiers().nativeElement;
    const fichiers = [...(champ.files ?? [])];
    champ.value = ''; // permet de choisir deux fois de suite le même fichier
    return this.ajouterImages(fichiers, this.imagePour);
  }

  protected deposer(e: DragEvent) {
    e.preventDefault();
    const images = [...(e.dataTransfer?.files ?? [])].filter((f) => f.type.startsWith('image/'));
    return this.ajouterImages(images);
  }

  private async ajouterImages(fichiers: File[], pour: string | null = null) {
    if (!fichiers.length || this.occupe()) return;
    this.occupe.set(true);
    this.retour.set("Ajout de l'image…");
    let probleme = '';
    for (const fichier of fichiers) {
      try {
        const { fichier: allege, proportion } = await preparerImage(fichier);
        const adresse = await firstValueFrom(this.contenus.televerser(allege));
        if (pour) this.remplirAvecImage(pour, adresse);
        else this.ajouter(creerImage(adresse, placesImage(proportion, this.saisie().zones.length)));
      } catch (erreur) {
        probleme =
          erreur instanceof HttpErrorResponse
            ? this.expliquer(erreur)
            : `« ${fichier.name} » ne peut pas être lue. Essayez un fichier JPG ou PNG.`;
      }
    }
    this.occupe.set(false);
    if (probleme || this.retour() === "Ajout de l'image…") this.retour.set(probleme);
  }

  private remplirAvecImage(id: string, adresse: string) {
    this.remplacer(id, (zone) => {
      if (zone.type === 'image') return { ...zone, image: adresse };
      const { opacite, arrondi, places } = zone;
      const image: ZoneImage = { ...creerImage(adresse, places), id, opacite, arrondi };
      return { ...image, ajustement: 'remplir' };
    });
  }

  // --- Modifier ---

  // Point de passage de toutes les modifications : l'ancien message d'envoi n'est plus vrai.
  private changer(suite: Parameters<Brouillon['modifier']>[0], groupe = '') {
    this.retour.set('');
    this.brouillon.modifier(suite, groupe);
  }

  private remplacer(id: string, transformer: (zone: Zone) => Zone, groupe = '') {
    const zones = this.saisie().zones.map((zone) => (zone.id === id ? transformer(zone) : zone));
    this.changer({ zones }, groupe);
  }

  protected changerFond(couleur: string) {
    this.changer({ couleur }, 'couleur-fond');
  }

  protected modifierZone(id: string, changement: Partial<Zone>, groupe: string) {
    this.remplacer(id, (zone) => ({ ...zone, ...changement }) as Zone, groupe);
  }

  protected placer(format: Format, id: string, place: Place, groupe = '') {
    this.remplacer(
      id,
      (zone) => ({ ...zone, places: { ...zone.places, [format]: place } }),
      groupe,
    );
  }

  protected choisir(format: Format, id: string | null) {
    this.formatActif.set(format);
    this.selection.set(id);
  }

  protected ecrire() {
    setTimeout(() => this.reglages()?.ecrire()); // le panneau s'affiche au prochain dessin
  }

  protected mesurer(format: Format, tailles: Map<string, number>) {
    this.tailles.update((toutes) => ({ ...toutes, [format]: tailles }));
  }

  protected agir(action: Action) {
    const zone = this.choisie();
    if (!zone) return;
    const { zones } = this.saisie();
    const format = this.formatActif();
    const place = zone.places[format];
    const rang = zones.indexOf(zone);
    const autres = zones.filter((z) => z !== zone);
    const mettreAuRang = (n: number) => {
      if (n < 0 || n >= zones.length) return;
      this.changer({ zones: [...autres.slice(0, n), zone, ...autres.slice(n)] });
    };

    switch (action) {
      case 'avancer':
        return mettreAuRang(rang + 1);
      case 'reculer':
        return mettreAuRang(rang - 1);
      case 'centrer-x':
        return this.placer(format, zone.id, { ...place, x: 50 - place.l / 2 });
      case 'centrer-y':
        return this.placer(format, zone.id, { ...place, y: 50 - place.h / 2 });
      case 'fond': {
        const places = { paysage: PLEIN_ECRAN, portrait: PLEIN_ECRAN };
        const fond: Zone = { ...zone, places, arrondi: 0 };
        if (fond.type === 'image') fond.ajustement = 'floue';
        return this.changer({ zones: [fond, ...autres] });
      }
      case 'dupliquer':
        this.ajouter(dupliquer(zone));
        return;
      case 'supprimer':
        this.selection.set(null);
        return this.changer({ zones: autres });
      case 'en-image':
        return this.choisirImages(zone.id);
      case 'en-texte': {
        if (zone.type !== 'forme') return;
        const texte = creerTexte(zone.places, zone.couleur, zone.couleur);
        const { id, opacite, arrondi } = zone;
        this.remplacer(id, () => ({ ...texte, id, opacite, arrondi }));
        return this.ecrire();
      }
    }
  }

  protected clavier(e: KeyboardEvent) {
    const cible = e.target as HTMLElement;
    const touche = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      if (touche === 'z' && !e.shiftKey) this.brouillon.annuler();
      else if (touche === 'y' || touche === 'z') this.brouillon.retablir();
      else if (touche === 'd' && this.choisie()) this.agir('dupliquer');
      else return;
      e.preventDefault();
      return;
    }
    if (cible.closest?.('input, textarea, select')) return;
    if (touche === 'escape') {
      this.dessiner.set(false);
      this.selection.set(null);
      return;
    }
    const zone = this.choisie();
    if (!zone) return;
    if (touche === 'delete' || touche === 'backspace') this.agir('supprimer');
    else if (touche.startsWith('arrow')) {
      const pas = e.shiftKey ? 50 : 5;
      const dx = touche === 'arrowleft' ? -pas : touche === 'arrowright' ? pas : 0;
      const dy = touche === 'arrowup' ? -pas : touche === 'arrowdown' ? pas : 0;
      const format = this.formatActif();
      const { place } = deplacer(zone.places[format], dx, dy, format);
      this.placer(format, zone.id, place, 'fleches' + zone.id);
    } else return;
    e.preventDefault();
  }

  // --- Envoyer ---

  protected async valider() {
    if (this.envoi()) return;
    const id = this.id();
    const envoyee = this.saisie();
    this.envoi.set(true);
    this.retour.set('Envoi…');
    try {
      const { contenu, ecrans } = await firstValueFrom(this.contenus.valider(id, envoyee));
      this.direct.recevoir(id, contenu);
      // Ce qui a été modifié pendant l'envoi reste en préparation.
      this.brouillon.depart.set(contenu);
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

  protected avantDepart(e: BeforeUnloadEvent) {
    if (this.brouillon.modifie()) e.preventDefault(); // le navigateur demande confirmation
  }

  private expliquer(erreur: unknown): string {
    if (erreur instanceof HttpErrorResponse) {
      if ([400, 401, 403, 404].includes(erreur.status)) return erreur.error.message;
      if (erreur.status === 413) return 'Image trop lourde.';
      if (erreur.status === 500) return "L'enregistrement n'a pas fonctionné.";
    }
    return "Pas de liaison avec l'application. Votre affiche est conservée, réessayez.";
  }
}
