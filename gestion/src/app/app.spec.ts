import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import type { Contenu } from '../../../commun/contenu';
import { App } from './app';
import { ContenuService } from './contenu.service';
import { DirectService } from './direct.service';

const contenu = (version: number, titre: string): Contenu => ({
  version,
  titre,
  message: '',
  couleur: '#14532d',
  image: null,
  positions: { portrait: null, paysage: null },
});

describe('Page de saisie', () => {
  const direct = { contenu: signal<Contenu | null>(null), ecrans: signal(1), relie: signal(true) };
  let reponse: Subject<{ contenu: Contenu; ecrans: number }>;
  let fixture: ComponentFixture<App>;
  let page: HTMLElement;

  const titre = () => page.querySelector<HTMLInputElement>('#titre')!;
  const ecrire = async (texte: string) => {
    titre().value = texte;
    titre().dispatchEvent(new Event('input', { bubbles: true }));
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
    TestBed.configureTestingModule({
      providers: [
        { provide: DirectService, useValue: direct },
        {
          provide: ContenuService,
          useValue: { valider: () => reponse, adresses: () => new Subject() },
        },
      ],
    });
    fixture = TestBed.createComponent(App);
    page = fixture.nativeElement;
    await fixture.whenStable();
  });

  it("suit les autres postes quand rien n'est en cours de saisie", async () => {
    expect(titre().value).toBe('Ancien');
    direct.contenu.set(contenu(2, 'Nouveau'));
    await fixture.whenStable();
    expect(titre().value).toBe('Nouveau');
  });

  it("garde la saisie en cours quand un autre poste valide, puis permet de l'abandonner", async () => {
    await ecrire('Brouillon');
    direct.contenu.set(contenu(2, 'Nouveau'));
    await fixture.whenStable();
    expect(titre().value).toBe('Brouillon');
    page.querySelector<HTMLButtonElement>('#autre-version button')!.click();
    await fixture.whenStable();
    expect(titre().value).toBe('Nouveau');
    expect(page.querySelector('#autre-version')).toBeNull();
  });

  it("garde ce qui est écrit pendant l'envoi", async () => {
    await ecrire('Promo');
    page.querySelector<HTMLButtonElement>('#valider')!.click();
    await ecrire('Promo suivante');
    reponse.next({ contenu: contenu(2, 'Promo'), ecrans: 1 });
    await fixture.whenStable();
    expect(titre().value).toBe('Promo suivante');
    expect(page.querySelector('#autre-version')).toBeNull();
  });

  it('signale une liaison coupée sans perdre la saisie', async () => {
    await ecrire('Promo');
    page.querySelector<HTMLButtonElement>('#valider')!.click();
    reponse.error(new Error('coupure'));
    await fixture.whenStable();
    expect(page.querySelector('#retour')!.textContent).toContain('Pas de liaison');
    expect(titre().value).toBe('Promo');
  });
});
