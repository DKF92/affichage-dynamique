import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import type { Contenu, ZoneTexte } from '../../../../commun/contenu';
import { ContenuService, type Saisie } from '../contenu.service';
import { DirectService } from '../direct.service';
import { Editeur } from './editeur';
import { creerTexte, placesTexte } from './zones';

const contenu = (version: number, texte: string): Contenu => ({
  version,
  couleur: '#14532d',
  zones: [{ ...creerTexte(placesTexte(0), '#14532d'), id: 't1', texte }],
});

describe('Éditeur', () => {
  const direct = { contenu: signal<Contenu | null>(null), ecrans: signal(1), relie: signal(true) };
  let reponse: Subject<{ contenu: Contenu; ecrans: number }>;
  let envoyee: Saisie | null;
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
    direct.contenu.set(contenu(1, 'Ancien'));
    reponse = new Subject();
    envoyee = null;
    const valider = (saisie: Saisie) => {
      envoyee = saisie;
      return reponse;
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: DirectService, useValue: direct },
        { provide: ContenuService, useValue: { valider, adresses: () => new Subject() } },
      ],
    });
    fixture = TestBed.createComponent(Editeur);
    page = fixture.nativeElement;
    await fixture.whenStable();
  });

  it("suit les autres postes quand rien n'est en préparation", async () => {
    expect(elements()).toEqual(['Ancien']);
    direct.contenu.set(contenu(2, 'Nouveau'));
    await fixture.whenStable();
    expect(elements()).toEqual(['Nouveau']);
  });

  it("garde l'affiche en cours quand un autre poste valide, puis permet de l'abandonner", async () => {
    await ecrire('Brouillon');
    direct.contenu.set(contenu(2, 'Nouveau'));
    await fixture.whenStable();
    expect(elements()).toEqual(['Brouillon']);
    await cliquer('#autre-version button');
    expect(elements()).toEqual(['Nouveau']);
    expect(page.querySelector('#autre-version')).toBeNull();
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
