import { HttpClient, HttpErrorResponse, HttpEventType } from '@angular/common/http';
import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { filter, firstValueFrom, map, tap } from 'rxjs';
import type { Media } from '../../../../commun/contenu';
import { DirectService } from '../direct.service';
import { expliquer } from '../envoi';
import { SessionService } from '../session.service';

const POIDS_MAX = 2 * 1024 ** 3;

// Un fichier en route vers le serveur.
export interface Depot {
  numero: number;
  nom: string;
  progres: number; // de 0 à 100
  probleme: string;
}

// Les images et les vidéos de l'entreprise, tenues à jour en direct. Les envois continuent quand on
// change de page dans l'application.
@Injectable({ providedIn: 'root' })
export class MediasService {
  private readonly http = inject(HttpClient);
  private readonly direct = inject(DirectService);
  private readonly session = inject(SessionService);

  private readonly parId = signal<Map<string, Media> | null>(null);
  readonly medias = computed(() => {
    const medias = this.parId();
    return medias && [...medias.values()].sort((a, b) => (a.creeLe < b.creeLe ? 1 : -1));
  }); // du plus récent au plus ancien ; null : pas encore reçus
  readonly depots = signal<Depot[]>([]);
  readonly enTravail = computed(
    () => this.medias()?.filter(({ etat }) => etat === 'attente' || etat === 'conversion') ?? [],
  );

  private readonly attentes = new Map<string, (media: Media | null) => void>();
  private recusPendantLecture: ((medias: Map<string, Media>) => void)[] | null = null;
  private numero = 0;
  private dernierEnvoi: Promise<unknown> = Promise.resolve();

  constructor() {
    this.direct.media.subscribe((media) => this.recevoir(media));
    this.direct.mediaSupprime.subscribe(({ id }) => this.oublier(id));
    // À chaque (re)connexion : des changements ont pu être manqués pendant la coupure.
    effect(() => {
      const relie = this.direct.relie();
      if (!this.session.moi()) this.parId.set(null);
      else if (relie && this.session.peut('publier')) untracked(() => this.charger());
    });
  }

  private async charger() {
    const recus: typeof this.recusPendantLecture = [];
    this.recusPendantLecture = recus;
    try {
      const liste = await firstValueFrom(this.http.get<Media[]>('/api/medias'));
      const medias = new Map(liste.map((media) => [media.id, media]));
      // Ce qui est arrivé en direct pendant la lecture est plus récent qu'elle.
      for (const changer of recus) changer(medias);
      this.parId.set(medias);
      for (const id of [...this.attentes.keys()]) this.conclure(id, medias.get(id) ?? null);
    } catch {
      /* la liaison en direct se rétablira et relancera la lecture */
    } finally {
      if (this.recusPendantLecture === recus) this.recusPendantLecture = null;
    }
  }

  private changer(changement: (medias: Map<string, Media>) => void) {
    this.recusPendantLecture?.push(changement);
    this.parId.update((medias) => {
      const suite = new Map(medias);
      changement(suite);
      return medias && suite;
    });
  }

  private recevoir(media: Media) {
    this.changer((medias) => medias.set(media.id, media));
    this.conclure(media.id, media);
  }

  private oublier(id: string) {
    this.changer((medias) => medias.delete(id));
    this.conclure(id, null);
  }

  private conclure(id: string, media: Media | null) {
    if (media && media.etat !== 'pret' && media.etat !== 'echec') return;
    this.attentes.get(id)?.(media);
    this.attentes.delete(id);
  }

  // Envoie un fichier, puis attend la fin de sa conversion. Retourne null en cas d'échec : la raison
  // est alors visible dans la liste des envois ou dans la médiathèque.
  async ajouter(fichier: File): Promise<Media | null> {
    const numero = ++this.numero;
    const suivre = (suite: Partial<Depot>) =>
      this.depots.update((depots) =>
        depots.map((d) => (d.numero === numero ? { ...d, ...suite } : d)),
      );
    this.depots.update((d) => [...d, { numero, nom: fichier.name, progres: 0, probleme: '' }]);
    if (fichier.size > POIDS_MAX) {
      suivre({ probleme: 'Fichier trop lourd : 2 Go au maximum.' });
      return null;
    }
    try {
      const media = await this.aSonTour(() =>
        firstValueFrom(
          this.http
            .post<Media>('/api/medias', fichier, {
              params: { nom: fichier.name.slice(-255) },
              headers: { 'Content-Type': 'application/octet-stream' },
              observe: 'events',
              reportProgress: true,
            })
            .pipe(
              tap((e) => {
                if (e.type === HttpEventType.UploadProgress && e.total) {
                  suivre({ progres: Math.round((100 * e.loaded) / e.total) });
                }
              }),
              filter((e) => e.type === HttpEventType.Response),
              map((e) => e.body!),
            ),
        ),
      );
      this.retirerDepot(numero);
      // La conversion a pu commencer, ou même finir, avant cette réponse.
      const connu = this.parId()?.get(media.id);
      if (!connu) this.changer((medias) => medias.has(media.id) || medias.set(media.id, media));
      if (connu?.etat === 'pret' || connu?.etat === 'echec') return reussi(connu);
      return reussi(await new Promise((fini) => this.attentes.set(media.id, fini)));
    } catch (erreur) {
      const disque = erreur instanceof HttpErrorResponse && erreur.status === 507;
      suivre({ probleme: disque ? erreur.error.message : expliquer(erreur) });
      return null;
    }
  }

  // Un envoi à la fois : le premier fichier arrive plus vite, et peut déjà se convertir.
  private aSonTour<T>(envoyer: () => Promise<T>): Promise<T> {
    const envoi = this.dernierEnvoi.then(envoyer);
    this.dernierEnvoi = envoi.catch(() => {});
    return envoi;
  }

  retirerDepot(numero: number) {
    this.depots.update((depots) => depots.filter((d) => d.numero !== numero));
  }

  async supprimer(id: string) {
    await firstValueFrom(this.http.delete(`/api/medias/${id}`));
    this.oublier(id);
  }

  // Les affichages dont les écrans montrent ce fichier en ce moment.
  usages({ adresse }: Media): string[] {
    if (!adresse) return [];
    return (this.direct.affichages() ?? [])
      .filter(({ contenu }) =>
        contenu.zones.some(
          (z) =>
            (z.type === 'image' && z.image === adresse) ||
            (z.type === 'video' && z.video === adresse),
        ),
      )
      .map(({ nom }) => nom);
  }
}

const reussi = (media: Media | null) => (media?.etat === 'pret' ? media : null);

// Ce que propose la fenêtre de choix des fichiers. Windows ne connaît pas le type de certains
// formats : on ajoute leurs extensions.
export const FICHIERS_ACCEPTES =
  'image/*,video/*,.heic,.heif,.avif,.webp,.svg,.psd,.jxl,.jp2,.tif,.tiff,.bmp,' +
  '.mov,.mkv,.avi,.wmv,.flv,.mts,.m2ts,.ts,.vob,.mpg,.mpeg,.3gp,.ogv,.mxf,.webm,.m4v';
