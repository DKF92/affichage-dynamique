import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { firstValueFrom, Subject } from 'rxjs';
import type { Affichage, Contenu, Media, ZoneTexte } from '../../../../commun/contenu';
import { ContenuService, type Saisie } from '../contenu.service';
import { DirectService } from '../direct.service';
import { MediasService } from '../mediatheque/medias.service';
import { Editeur } from './editeur';
import { creerTexte, placesTexte } from './zones';

const contenu = (version: number, texte: string): Contenu => ({
  version,
  couleur: '#14532d',
  zones: [{ ...creerTexte(placesTexte(0), '#14532d'), id: 't1', texte }],
});

describe('Éditeur', () => {
  const affichages = signal<Affichage[] | null>(null);
  const direct = {
    affichages,
    recevoir: (id: string, contenu: Contenu) =>
      affichages.update((liste) => liste!.map((a) => (a.id === id ? { ...a, contenu } : a))),
  };
  let converti: Subject<Media | null>;
  const medias = {
    depots: signal([]),
    enTravail: signal([]),
    medias: signal<Partial<Media>[]>([]),
    usages: () => [],
    ajouter: () => firstValueFrom(converti),
  };
  const montrer = (contenu: Contenu) => direct.recevoir('a1', contenu);
  let reponse: Subject<{ contenu: Contenu; ecrans: number }>;
  let envoyee: Saisie | null;
  let destination: string;
  let fixture: ComponentFixture<Editeur>;
  let page: HTMLElement;

  const elements = () => [...page.querySelectorAll('li button')].map((b) => b.textContent!.trim());
  const champ = () => page.querySelector<HTMLTextAreaElement>('textarea')!;
  const cliquer = async (bouton: string | Element) => {
    const cible = typeof bouton === 'string' ? page.querySelector(bouton)! : bouton;
    (cible as HTMLElement).click();
    await fixture.whenStable();
  };
  const bouton = (nom: string) =>
    [...page.querySelectorAll('button')].find((b) => b.textContent!.trim() === nom)!;
  const ecrire = async (texte: string) => {
    if (!champ()) await cliquer('li button');
    champ().value = texte;
    champ().dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
  };

  beforeEach(async () => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
    affichages.set([
      { id: 'a1', nom: 'Vitrine', contenu: contenu(1, 'Ancien') },
      { id: 'a2', nom: 'Caisse', contenu: contenu(1, 'Merci') },
    ]);
    reponse = new Subject();
    converti = new Subject();
    envoyee = null;
    const valider = (id: string, saisie: Saisie) => {
      destination = id;
      envoyee = saisie;
      return reponse;
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: DirectService, useValue: direct },
        { provide: ContenuService, useValue: { valider } },
        { provide: MediasService, useValue: medias },
      ],
    });
    fixture = TestBed.createComponent(Editeur);
    fixture.componentRef.setInput('id', 'a1');
    page = fixture.nativeElement;
    await fixture.whenStable();
  });

  it("suit les autres postes quand rien n'est en préparation", async () => {
    expect(elements()).toEqual(['Ancien']);
    montrer(contenu(2, 'Nouveau'));
    await fixture.whenStable();
    expect(elements()).toEqual(['Nouveau']);
  });

  it("garde l'affiche en cours quand un autre poste valide, puis permet de l'abandonner", async () => {
    await ecrire('Brouillon');
    montrer(contenu(2, 'Nouveau'));
    await fixture.whenStable();
    expect(elements()).toEqual(['Brouillon']);
    await cliquer('#autre-version button');
    expect(elements()).toEqual(['Nouveau']);
    expect(page.querySelector('#autre-version')).toBeNull();
  });

  it("n'envoie et ne suit que son propre affichage", async () => {
    expect(page.querySelector('h1')!.textContent).toBe('Vitrine');
    direct.recevoir('a2', contenu(5, 'Bonsoir'));
    await fixture.whenStable();
    expect(elements()).toEqual(['Ancien']);
    await cliquer('#valider');
    expect(destination).toBe('a1');
  });

  it("repart de l'autre affichage quand l'adresse change", async () => {
    fixture.componentRef.setInput('id', 'a2'); // même version, contenu différent
    await fixture.whenStable();
    expect(elements()).toEqual(['Merci']);
  });

  it("prévient quand l'affichage a été supprimé ailleurs", async () => {
    await ecrire('Brouillon');
    affichages.update((liste) => liste!.slice(1));
    await fixture.whenStable();
    expect(page.querySelector('[role="alert"]')!.textContent).toContain("n'existe plus");
    expect(elements()).toEqual(['Brouillon']);
  });

  it("garde ce qui est modifié pendant l'envoi", async () => {
    await ecrire('Promo');
    await cliquer('#valider');
    await ecrire('Promo suivante');
    reponse.next({ contenu: contenu(2, 'Promo'), ecrans: 1 });
    await fixture.whenStable();
    expect(elements()).toEqual(['Promo suivante']);
    expect(page.querySelector('#autre-version')).toBeNull();
  });

  it("signale une liaison coupée sans perdre l'affiche", async () => {
    await ecrire('Promo');
    await cliquer('#valider');
    reponse.error(new Error('coupure'));
    await fixture.whenStable();
    await vi.waitFor(() =>
      expect(page.querySelector('#retour')!.textContent).toContain('Pas de liaison'),
    );
    expect(elements()).toEqual(['Promo']);
  });

  it('ajoute, ordonne, supprime, puis annule et rétablit', async () => {
    await cliquer('#ajouter-texte');
    expect(elements()).toEqual(['Votre texte', 'Ancien']);
    await cliquer(bouton('Reculer'));
    expect(elements()).toEqual(['Ancien', 'Votre texte']);
    await cliquer(bouton('Supprimer'));
    expect(elements()).toEqual(['Ancien']);
    await cliquer('[aria-label="Annuler"]');
    expect(elements()).toEqual(['Ancien', 'Votre texte']);
    await cliquer('[aria-label="Rétablir"]');
    expect(elements()).toEqual(['Ancien']);
  });

  const video = { id: 'm1', nom: 'four.mov', etat: 'pret', type: 'video', largeur: 1920 };
  const fini = { ...video, hauteur: 1080, adresse: '/medias/e/m1.mp4' } as Media;
  const deposer = async () => {
    const e = new Event('drop', { bubbles: true });
    const fichiers = [new File(['x'], 'four.mov')];
    page
      .querySelector('.plateau')!
      .dispatchEvent(Object.assign(e, { dataTransfer: { files: fichiers } }));
    await fixture.whenStable();
  };

  it('laisse travailler pendant la conversion, puis pose la vidéo sur la bonne affiche', async () => {
    await deposer();
    await ecrire('Entre-temps');
    expect(page.querySelector<HTMLButtonElement>('#valider')!.disabled).toBe(false);
    converti.next(fini);
    await vi.waitFor(() => expect(elements()).toEqual(['Vidéo', 'Entre-temps']));

    converti = new Subject();
    await deposer();
    fixture.componentRef.setInput('id', 'a2');
    await fixture.whenStable();
    converti.next(fini);
    await fixture.whenStable();
    expect(elements()).toEqual(['Merci']);
  });

  it('prend un fichier dans la médiathèque', async () => {
    HTMLDialogElement.prototype.showModal ??= () => {}; // absent de jsdom
    medias.medias.set([fini]);
    await cliquer('#mediatheque');
    await cliquer('[aria-label="Choisir four.mov"]');
    expect(elements()).toEqual(['Vidéo', 'Ancien']);
    expect(page.querySelector('app-fenetre')).toBeNull();
  });

  it('annule une phrase tapée en une seule fois', async () => {
    await ecrire('P');
    await ecrire('Pr');
    await ecrire('Promo');
    await cliquer('[aria-label="Annuler"]');
    expect(elements()).toEqual(['Ancien']);
  });

  it('déplace au clavier dans un seul format', async () => {
    await cliquer('li button');
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await cliquer('#valider');
    const avant = contenu(1, '').zones[0].places;
    const { places } = envoyee!.zones[0] as ZoneTexte;
    expect(places.paysage.x).toBeGreaterThan(avant.paysage.x);
    expect(places.portrait).toEqual(avant.portrait);
  });
});
