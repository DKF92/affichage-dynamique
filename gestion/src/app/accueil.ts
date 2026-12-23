import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Affichage } from '../../../commun/contenu';
import { DirectService } from './direct.service';
import { Icone } from './icone';
import { MediasService } from './mediatheque/medias.service';
import { SessionService } from './session.service';
import { Televiseur } from './televiseur';

@Component({
  selector: 'app-accueil',
  imports: [RouterLink, Icone, Televiseur],
  templateUrl: './accueil.html',
  styleUrl: './accueil.css',
})
export class Accueil {
  protected readonly session = inject(SessionService);
  protected readonly direct = inject(DirectService);
  protected readonly medias = inject(MediasService);

  protected readonly total = computed(() =>
    Object.values(this.direct.ecrans()).reduce((a, b) => a + b, 0),
  );
  // En grand : l'affichage choisi, sinon celui qui est vu sur le plus d'écrans.
  protected readonly choix = signal<string | null>(null);
  protected readonly vedette = computed(() => {
    const affichages = this.direct.affichages() ?? [];
    return (
      affichages.find((a) => a.id === this.choix()) ??
      affichages.reduce<Affichage | undefined>(
        (vu, a) => (vu && this.nombre(vu.id) >= this.nombre(a.id) ? vu : a),
        undefined,
      )
    );
  });

  protected nombre(id: string) {
    return this.direct.ecrans()[id] ?? 0;
  }
  protected etat(id: string) {
    const n = this.nombre(id);
    if (!n) return 'Aucun écran connecté';
    return n === 1 ? '1 écran connecté' : `${n} écrans connectés`;
  }

  // Les téléviseurs s'orientent légèrement vers la souris.
  protected orienter(e: PointerEvent, scene: HTMLElement) {
    if (e.pointerType !== 'mouse') return;
    const { left, top, width, height } = scene.getBoundingClientRect();
    scene.style.setProperty('--x', String((e.clientX - left) / width - 0.5));
    scene.style.setProperty('--y', String((e.clientY - top) / height - 0.5));
  }
  protected redresser(scene: HTMLElement) {
    scene.style.removeProperty('--x');
    scene.style.removeProperty('--y');
  }
}
