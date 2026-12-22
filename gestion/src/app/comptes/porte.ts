import { Component } from '@angular/core';
import { Logo } from '../logo';

// Mise en page des pages ouvertes sans être connecté : le formulaire, à côté d'une vitrine.
@Component({
  selector: 'app-porte',
  imports: [Logo],
  template: `
    <main>
      <app-logo />
      <ng-content />
    </main>
    <div class="vitrine" aria-hidden="true">
      <div class="ecran promo">
        <b>-20 %</b>
        <span>sur les chaussures, jusqu'à samedi</span>
      </div>
      <div class="ecran menu">
        <b>Menu du jour</b>
        <span>Velouté de potiron</span><span>Lieu noir, riz citronné</span
        ><span>Tarte aux poires</span>
      </div>
      <div class="ecran horaires"><span>Ouvert ce soir jusqu'à</span><b>19 h 30</b></div>
    </div>
  `,
  styleUrl: './porte.css',
})
export class Porte {}
