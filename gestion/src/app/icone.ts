import { Component, computed, input } from '@angular/core';

// Un tracé par icône, dans un carré de 24 : un seul style de trait partout.
const TRACES = {
  accueil: 'M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19zM9.5 20.5V14h5v6.5',
  affichage:
    'M5.5 4h13A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5v-13A1.5 1.5 0 0 1 5.5 4M4 9.5h16M10 9.5V20',
  ecrans:
    'M4.5 4.5h15A1.5 1.5 0 0 1 21 6v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 15V6a1.5 1.5 0 0 1 1.5-1.5M12 16.5V20M8 20h8',
  equipe:
    'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.6c2.1.8 3.5 2.8 3.5 5.4',
  reglages:
    'M4 7h9M17 7h3M4 17h3M11 17h9M15 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4M9 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4',
  personne: 'M12 11.5a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4.5 20.5c0-4 3.3-6.5 7.5-6.5s7.5 2.5 7.5 6.5',
  entreprise:
    'M4 10v9A1.5 1.5 0 0 0 5.5 20.5h13A1.5 1.5 0 0 0 20 19v-9M3 8l2-4.5h14L21 8c0 1.5-1 2.5-2.3 2.5S16.5 9.5 16.5 8.5c0 1-1 2-2.25 2S12 9.5 12 8.5c0 1-1 2-2.25 2S7.5 9.5 7.5 8.5c0 1-1 2-2.2 2S3 9.5 3 8M9.5 20.5V15h5v5.5',
  cadenas:
    'M6.5 10.5h11A1.5 1.5 0 0 1 19 12v7a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19v-7a1.5 1.5 0 0 1 1.5-1.5M8 10.5V7.5a4 4 0 0 1 8 0v3',
  sortie:
    'M14 4H6.5A1.5 1.5 0 0 0 5 5.5v13A1.5 1.5 0 0 0 6.5 20H14M10 12h11M17.5 8.5 21 12l-3.5 3.5',
  retour: 'M19 12H5M11 6l-6 6 6 6',
  plus: 'M12 5v14M5 12h14',
  fermer: 'M6 6l12 12M18 6 6 18',
  coche: 'M5 12.5 10 17.5 19.5 7',
  crayon: 'M4 20l1-4.5L16 4.5a2 2 0 0 1 3 0l.5.5a2 2 0 0 1 0 3L8.5 19zM14 6.5l3.5 3.5',
  copier:
    'M9.5 8.5h9A1.5 1.5 0 0 1 20 10v9a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 8 19v-9a1.5 1.5 0 0 1 1.5-1.5M5 15.5A1.5 1.5 0 0 1 4 14V5a1.5 1.5 0 0 1 1.5-1.5h9A1.5 1.5 0 0 1 16 5',
  ouvrir:
    'M14 4h6v6M20 4l-9 9M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10',
  courriel:
    'M4.5 5.5h15A1.5 1.5 0 0 1 21 7v10a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17V7a1.5 1.5 0 0 1 1.5-1.5M3.5 7l8.5 6 8.5-6',
  corbeille:
    'M4 6.5h16M9 6.5V4h6v2.5M6 6.5l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13M10 10.5v6M14 10.5v6',
  cle: 'M8 20a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9M11.5 12.5 20 4M16.5 7.5l3 3',
  coupure:
    'M3 3l18 18M5 12.5a10 10 0 0 1 4.5-2.6M2 9a15 15 0 0 1 5-3M19 12.5a10 10 0 0 0-4-2.4M22 9a15 15 0 0 0-11-4M8.5 16a5 5 0 0 1 7 0M12 20h.01',
  texte: 'M5 7.5V5h14v2.5M12 5v14M9 19h6',
  image:
    'M5.5 5h13A1.5 1.5 0 0 1 20 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5v-11A1.5 1.5 0 0 1 5.5 5M9 11a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3M4.5 18l5-5 3.5 3 3-3 4 4',
  video:
    'M4.5 6h10A1.5 1.5 0 0 1 16 7.5v9a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 3 16.5v-9A1.5 1.5 0 0 1 4.5 6M16 10.5l5-3v9l-5-3',
  mediatheque:
    'M8.5 4h10A1.5 1.5 0 0 1 20 5.5v10a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 7 15.5v-10A1.5 1.5 0 0 1 8.5 4M4 8v10.5A1.5 1.5 0 0 0 5.5 20H16M11.5 7.5v6l5-3z',
  zone: 'M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M11 4h2M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 11v2M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M13 20h-2M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M4 13v-2',
  annuler: 'M8.5 5 4.5 9l4 4M4.5 9H15a5 5 0 0 1 0 10H9',
  retablir: 'M15.5 5l4 4-4 4M19.5 9H9a5 5 0 0 0 0 10h6',
  avancer: 'M12 19V5M6 11l6-6 6 6',
  reculer: 'M12 5v14M6 13l6 6 6-6',
  'centrer-x': 'M12 3v18M6 7.5h12v3H6zM8 14h8v3H8z',
  'centrer-y': 'M3 12h18M7.5 6v12h3V6zM14 8v8h3V8z',
  fond: 'M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5zM8 11V8h3M16 13v3h-3',
  paysage:
    'M4.5 6h15A1.5 1.5 0 0 1 21 7.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 16.5v-9A1.5 1.5 0 0 1 4.5 6',
  portrait:
    'M7.5 3h9A1.5 1.5 0 0 1 18 4.5v15a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19.5v-15A1.5 1.5 0 0 1 7.5 3',
} as const;
export type NomIcone = keyof typeof TRACES;

@Component({
  selector: 'app-icone',
  host: { 'aria-hidden': 'true' },
  template: `<svg viewBox="0 0 24 24"><path [attr.d]="trace()" /></svg>`,
  styles: `
    :host,
    svg {
      display: block;
      flex: none;
      width: var(--taille-icone, 20px);
      height: var(--taille-icone, 20px);
    }
    path {
      fill: none;
      stroke: currentColor;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
  `,
})
export class Icone {
  readonly nom = input.required<NomIcone>();
  protected readonly trace = computed(() => TRACES[this.nom()]);
}
