import { Component, inject } from '@angular/core';
import { DirectService } from './direct.service';
import { Editeur } from './editeur/editeur';

@Component({
  selector: 'app-root',
  imports: [Editeur],
  templateUrl: './app.html',
})
export class App {
  protected readonly direct = inject(DirectService);
}
