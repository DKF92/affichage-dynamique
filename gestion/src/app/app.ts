import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { SessionService } from './session.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: `
    @if (!session.etat()) {
      <p class="attente" role="status">Liaison avec l'application…</p>
    }
    <router-outlet />
  `,
  styles: `
    .attente {
      display: grid;
      place-items: center;
      min-height: 100dvh;
      margin: 0;
      color: var(--encre-douce);
    }
  `,
})
export class App {
  protected readonly session = inject(SessionService);
}
