import { HttpClient, HttpErrorResponse, type HttpInterceptorFn } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';
import { firstValueFrom, retry, tap } from 'rxjs';

export type Role = 'lecteur' | 'editeur' | 'administrateur';
export type Droit = 'publier' | 'ecrans' | 'administrer';

export interface Moi {
  id: string;
  nom: string;
  email: string;
  role: Role;
  entrepriseId: string;
  entreprise: string;
  droits: Droit[];
}
interface Etat {
  moi: Moi | null;
  premier?: boolean; // aucun compte n'existe encore
  inscription?: boolean; // cette page a le droit de créer une entreprise
}

// Qui est connecté, et ce que cette personne peut faire. Le serveur vérifie toujours les droits :
// ici, ils ne servent qu'à ne pas proposer ce qui serait refusé.
@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private sortie = false; // déconnexion demandée ici : ne pas la prendre pour une coupure

  readonly etat = signal<Etat | null>(null); // null : le serveur n'a pas encore répondu
  readonly moi = computed(() => this.etat()?.moi ?? null);

  peut(droit: Droit): boolean {
    return this.moi()?.droits.includes(droit) ?? false;
  }

  // Insiste tant que le serveur ne répond pas : il peut démarrer après la page.
  async charger(): Promise<Etat> {
    const etat = await firstValueFrom(
      this.http.get<Etat>('/api/session').pipe(retry({ delay: 2000 })),
    );
    this.etat.set(etat);
    return etat;
  }

  // La connexion a pu être fermée ailleurs, ou le rôle changé.
  async verifier() {
    const avant = this.moi();
    if (!avant || this.sortie) return;
    const { moi } = await this.charger();
    if (!moi) {
      const retour = this.router.url;
      await this.router.navigate(['/connexion'], { queryParams: { retour } });
    } else if (moi.role !== avant.role) {
      await this.router.navigateByUrl('/');
    }
  }

  async envoyer(chemin: 'connexion' | 'inscription' | 'lien/mot-de-passe', saisie: object) {
    await firstValueFrom(this.http.post(`/api/${chemin}`, saisie));
    await this.charger();
  }

  async deconnecter() {
    this.sortie = true;
    try {
      await firstValueFrom(this.http.post('/api/deconnexion', {}));
      await this.charger();
      await this.router.navigateByUrl('/connexion');
    } finally {
      this.sortie = false;
    }
  }
}

// Une demande refusée peut vouloir dire que la session est finie ou que le rôle a changé.
export const suivreRefus: HttpInterceptorFn = (requete, suite) => {
  const session = inject(SessionService);
  return suite(requete).pipe(
    tap({
      error: (e) => {
        if (e instanceof HttpErrorResponse && [401, 403].includes(e.status)) session.verifier();
      },
    }),
  );
};

export const connecte: CanActivateFn = async (route, adresse) => {
  const session = inject(SessionService);
  const router = inject(Router);
  const etat = session.etat() ?? (await session.charger());
  if (etat.moi) {
    const droit = route.data['droit'] as Droit | undefined;
    return !droit || session.peut(droit) || router.parseUrl('/');
  }
  if (etat.premier) return router.parseUrl('/inscription');
  return router.createUrlTree(['/connexion'], {
    queryParams: adresse.url === '/' ? {} : { retour: adresse.url },
  });
};

export const deconnecte: CanActivateFn = async () => {
  const session = inject(SessionService);
  const router = inject(Router);
  const etat = session.etat() ?? (await session.charger());
  return !etat.moi || router.parseUrl('/');
};
