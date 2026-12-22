import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, of, retry } from 'rxjs';
import { ContenuService } from '../contenu.service';

@Component({
  selector: 'app-ouvrir-ecran',
  template: `
    <h2>Ouvrir un écran</h2>
    <p><a href="/ecran/" target="_blank" rel="noopener">Ouvrir un écran sur cet appareil</a></p>
    @if (adresses().length) {
      <p>
        Sur une télévision, une tablette ou un téléphone relié au même Wi-Fi, ouvrez cette adresse :
      </p>
      <ul>
        @for (adresse of adresses(); track adresse) {
          <li>{{ adresse }}/ecran</li>
        }
      </ul>
    }
  `,
  styles: `
    h2 {
      margin: 0 0 8px;
      font-size: 16px;
    }
    p {
      margin: 0 0 8px;
    }
    a {
      color: var(--marque, #14532d);
      font-weight: 600;
    }
    ul {
      margin: 0;
      padding-left: 20px;
      font-weight: 600;
      overflow-wrap: anywhere;
    }
  `,
})
export class OuvrirEcran {
  protected readonly adresses = toSignal(
    inject(ContenuService)
      .adresses()
      .pipe(
        retry({ count: 10, delay: 2000 }), // le serveur peut démarrer après la page
        catchError(() => of<string[]>([])),
      ),
    { initialValue: [] },
  );
}
