import { Component, computed, input } from '@angular/core';

const TRACES = {
  accueil: 'M3 11 12 3.5 21 11M5.5 9v11h13V9M10 20v-6h4v6',
  affichage: 'M4 4h16v16H4zM8 9h8M12 9v7',
  ecrans: 'M3 4.5h18v12H3zM12 16.5V20M8 20h8',
  equipe:
    'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.6c2.1.8 3.5 2.8 3.5 5.4',
  reglages: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.5v-5M9 19.5v-5',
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
      width: 22px;
      height: 22px;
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
