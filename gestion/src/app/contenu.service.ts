import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map } from 'rxjs';
import type { Contenu } from '../../../commun/contenu';

export type Saisie = Omit<Contenu, 'version'>;

@Injectable({ providedIn: 'root' })
export class ContenuService {
  private readonly http = inject(HttpClient);

  valider({ couleur, zones }: Saisie) {
    return this.http.post<{ contenu: Contenu; ecrans: number }>('/api/contenu', { couleur, zones });
  }

  // Enregistre l'image sur le serveur et retourne son adresse. Les écrans n'en savent rien encore.
  televerser(image: Blob) {
    return this.http
      .post<{ image: string }>('/api/images', image, { headers: { 'Content-Type': image.type } })
      .pipe(map((reponse) => reponse.image));
  }

  adresses() {
    return this.http.get<string[]>('/api/adresses');
  }
}
