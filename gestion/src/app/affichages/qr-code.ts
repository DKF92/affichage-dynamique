import { Component, computed, input } from '@angular/core';
import { encode } from 'uqr';

// Toujours noir sur blanc avec sa marge : sans cela, certains téléphones ne le lisent pas.
@Component({
  selector: 'app-qr-code',
  template: `
    <svg
      role="img"
      [attr.aria-label]="'QR code vers ' + texte()"
      [attr.viewBox]="'0 0 ' + code().taille + ' ' + code().taille"
      shape-rendering="crispEdges"
    >
      <path fill="#fff" [attr.d]="'M0 0h' + code().taille + 'v' + code().taille + 'H0z'" />
      <path fill="#000" [attr.d]="code().trace" />
    </svg>
  `,
  styles: ':host, svg { display: block; width: 100%; }',
})
export class QrCode {
  readonly texte = input.required<string>();
  protected readonly code = computed(() => {
    const { size, data } = encode(this.texte(), { ecc: 'M', border: 4 });
    const trace = data
      .flatMap((ligne, y) => ligne.map((noir, x) => (noir ? `M${x} ${y}h1v1h-1z` : '')))
      .join('');
    return { taille: size, trace };
  });
}
