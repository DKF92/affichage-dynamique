import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Cadre } from './cadre';
import { DirectService } from './direct.service';
import { type Droit, SessionService } from './session.service';

it.each<[string, Droit[], string[]]>([
  ['lecteur', [], ['Accueil', 'Réglages']],
  [
    'éditeur',
    ['publier', 'ecrans'],
    ['Accueil', 'Affichages', 'Écrans', 'Médiathèque', 'Réglages'],
  ],
])('ne propose au rôle %s que ses pages', async (_, droits, pages) => {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: DirectService, useValue: { relie: signal(true) } },
      {
        provide: SessionService,
        useValue: { moi: signal(null), peut: (droit: Droit) => droits.includes(droit) },
      },
    ],
  });
  const fixture = TestBed.createComponent(Cadre);
  await fixture.whenStable();
  const liens = [...(fixture.nativeElement as HTMLElement).querySelectorAll('nav a')];
  expect(liens.map((a) => a.textContent!.trim())).toEqual(pages);
});
