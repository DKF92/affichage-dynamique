import { Component, computed, ElementRef, input, output, viewChild } from '@angular/core';
import type { Format, Police, Zone, ZoneTexte } from '../../../../commun/contenu';
import { Icone } from '../icone';
import { encreSur } from './zones';

export type Action =
  | 'avancer'
  | 'reculer'
  | 'centrer-x'
  | 'centrer-y'
  | 'fond'
  | 'dupliquer'
  | 'supprimer'
  | 'en-texte'
  | 'en-image'
  | 'en-media';

const NOMS_POLICES: [Police, string][] = [
  ['montserrat', 'Moderne'],
  ['inter', 'Simple'],
  ['oswald', 'Étroite'],
  ['playfair', 'Élégante'],
  ['pacifico', 'Manuscrite'],
];

const NOMS_HAUTEURS: [ZoneTexte['vertical'], string][] = [
  ['haut', 'En haut'],
  ['milieu', 'Au milieu'],
  ['bas', 'En bas'],
];

// Réglages de la zone choisie.
@Component({
  selector: 'app-reglages',
  imports: [Icone],
  templateUrl: './reglages.html',
  styleUrl: './reglages.css',
})
export class Reglages {
  readonly zone = input.required<Zone>();
  readonly format = input.required<Format>();
  readonly tailles = input.required<Record<Format, Map<string, number>>>();

  // Le groupe rassemble les petites modifications successives pour les annuler en une fois.
  readonly modifier = output<{ changement: Partial<Zone>; groupe: string }>();
  readonly action = output<Action>();

  protected readonly polices = NOMS_POLICES;
  protected readonly hauteurs = NOMS_HAUTEURS;
  protected readonly tailleReelle = computed(
    () => this.tailles()[this.format()].get(this.zone().id) ?? 0,
  );
  private readonly champTexte = viewChild<ElementRef<HTMLTextAreaElement>>('texte');

  ecrire() {
    this.champTexte()?.nativeElement.focus();
    this.champTexte()?.nativeElement.select();
  }

  protected changer(changement: Partial<Zone>, groupe = '') {
    this.modifier.emit({ changement, groupe: groupe && groupe + this.zone().id });
  }

  protected nomMedia({ type }: Zone) {
    return type === 'video' ? 'Vidéo' : 'Image';
  }

  protected basculerFond(zone: ZoneTexte, avecFond: boolean) {
    const fond = avecFond ? '#14532d' : null;
    this.changer(fond ? { fond, couleur: encreSur(fond) } : { fond });
  }

  // En passant à une taille choisie, on part de celle qui est affichée.
  protected basculerTaille(zone: ZoneTexte, automatique: boolean) {
    const tailles = this.tailles();
    const reelle = (format: Format) => Math.max(10, tailles[format].get(zone.id) ?? 80);
    this.changer({
      tailles: automatique ? null : { paysage: reelle('paysage'), portrait: reelle('portrait') },
    });
  }

  protected changerTaille(zone: ZoneTexte, valeur: number) {
    if (!zone.tailles || !(valeur >= 10 && valeur <= 900)) return;
    this.changer({ tailles: { ...zone.tailles, [this.format()]: valeur } }, 'taille');
  }
}
