import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { Ecran } from '../../../../commun/contenu';
import { Confirmation } from '../confirmation';
import { DirectService } from '../direct.service';
import { Envoi } from '../envoi';
import { Fenetre } from '../fenetre';
import { Icone } from '../icone';
import { Televiseur } from '../televiseur';

// Les écrans installés : ce qu'ils montrent, s'ils sont allumés, et de quoi les couper.
@Component({
  selector: 'app-ecrans',
  imports: [DatePipe, Fenetre, Icone, RouterLink, Televiseur],
  templateUrl: './ecrans.html',
  styles: `
    article {
      min-width: 0;
      overflow: hidden;
    }
    .piece {
      margin: -25px -25px 20px;
      padding: 26px 30px 34px;
      overflow: hidden;
    }
    .eteint app-televiseur {
      filter: grayscale(0.8) brightness(0.45);
    }
    .sans {
      display: grid;
      place-items: center;
      aspect-ratio: 16 / 9;
    }
    .titre {
      display: grid;
      gap: 8px;
      justify-items: start;
      margin-bottom: 16px;
    }
    h2 {
      min-width: 0;
      margin: 0;
      overflow-wrap: anywhere;
    }
    .gestion {
      display: flex;
      justify-content: flex-end;
      margin: 8px -10px -12px 0;
    }
    form .choix {
      display: flex;
      gap: 10px;
      justify-content: flex-end;
      margin-top: 20px;
    }
    @media (max-width: 760px) {
      .piece {
        margin: -21px -19px 18px;
      }
    }
  `,
})
export class Ecrans {
  private readonly http = inject(HttpClient);
  private readonly confirmation = inject(Confirmation);
  protected readonly direct = inject(DirectService);
  protected readonly envoi = new Envoi();
  protected readonly enregistrement = new Envoi();
  protected readonly nommage = signal<Ecran | null>(null);

  protected readonly ecrans = computed(() => {
    const affichages = this.direct.affichages();
    if (!affichages) return null;
    return this.direct.installes()?.map((ecran) => ({
      ...ecran,
      affichage: affichages.find((a) => a.id === ecran.affichageId),
    }));
  });
  // Écrans connectés avec le lien d'un affichage, et non avec leur propre clé.
  protected readonly parLien = computed(() => {
    const connectes = Object.values(this.direct.ecrans()).reduce((total, n) => total + n, 0);
    const installes = this.direct.installes()?.filter((e) => e.connecte && e.affichageId) ?? [];
    return Math.max(0, connectes - installes.length);
  });

  protected async changer({ id, affichageId }: Ecran, choix: HTMLSelectElement) {
    const change = await this.envoi.lancer(async () => {
      await firstValueFrom(this.http.patch(`/api/ecrans/${id}`, { affichageId: choix.value }));
    });
    if (!change) choix.value = affichageId ?? '';
  }

  protected renommer(ecran: Ecran) {
    this.enregistrement.erreur.set('');
    this.nommage.set(ecran);
  }
  protected async enregistrerNom({ id }: Ecran, nom: string) {
    const enregistre = await this.enregistrement.lancer(async () => {
      await firstValueFrom(this.http.patch(`/api/ecrans/${id}`, { nom }));
    });
    if (enregistre) this.nommage.set(null);
  }

  protected async couper({ id, nom }: Ecran) {
    const accord = await this.confirmation.demander({
      titre: `Couper « ${nom} » ?`,
      texte:
        "Son affiche s'efface et sa clé ne vaut plus rien. Pour le remettre en marche, il faudra le relier avec un nouveau code.",
      action: 'Couper',
      danger: true,
    });
    if (!accord) return;
    await this.envoi.lancer(async () => {
      await firstValueFrom(this.http.delete(`/api/ecrans/${id}`));
    });
  }
}
