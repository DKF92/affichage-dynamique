import { Controller, type MessageEvent, Query, Sse } from '@nestjs/common';
import type { Observable } from 'rxjs';
import { ContenuService } from '../contenu/contenu.service.js';
import { DirectService } from './direct.service.js';

@Controller('api/direct')
export class DirectController {
  constructor(
    private readonly direct: DirectService,
    private readonly contenu: ContenuService,
  ) {}

  // Liaison qui reste ouverte : le serveur y envoie chaque changement (Server-Sent Events).
  @Sse()
  ouvrir(@Query('role') role?: string): Observable<MessageEvent> {
    return this.direct.ouvrir(role === 'ecran' ? 'ecran' : 'gestion', this.contenu.lire());
  }
}
