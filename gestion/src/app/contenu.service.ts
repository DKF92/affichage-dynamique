import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { Contenu } from '../../../commun/contenu';

export type Saisie = Omit<Contenu, 'version'>;

@Injectable({ providedIn: 'root' })
export class ContenuService {
  private readonly http = inject(HttpClient);

  valider(saisie: Saisie) {
    return this.http.post<{ contenu: Contenu; ecrans: number }>('/api/contenu', saisie);
  }

  adresses() {
    return this.http.get<string[]>('/api/adresses');
  }
}
