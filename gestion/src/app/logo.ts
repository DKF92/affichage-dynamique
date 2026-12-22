import { Component } from '@angular/core';

// Le logo : un écran en paysage, un écran en portrait et une affiche allumée.
@Component({
  selector: 'app-logo',
  template: `
    <svg viewBox="0 0 36 36" aria-hidden="true">
      <rect width="36" height="36" rx="10" fill="#2340e8" />
      <rect x="7" y="8" width="13" height="9" rx="2" fill="#fff" />
      <rect x="7" y="19.5" width="13" height="8.5" rx="2" fill="#ff7a45" />
      <rect x="22.5" y="8" width="6.5" height="20" rx="2" fill="#fff" />
    </svg>
    <span>Affichage dynamique</span>
  `,
  styles: `
    :host {
      display: flex;
      gap: 11px;
      align-items: center;
      font-family: var(--police-titre);
      font-size: 16px;
      font-weight: 700;
      letter-spacing: -0.02em;
      line-height: 1.1;
    }
    svg {
      flex: none;
      width: 36px;
      height: 36px;
    }
  `,
})
export class Logo {}
