import { BadRequestException, ValidationPipe, type ValidationError } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { CHEMINS } from './chemins.js';
import { MediasService } from './medias/medias.service.js';
import { securiser } from './securite.js';

function premierMessage(erreurs: ValidationError[]): string {
  const [erreur] = erreurs;
  if (!erreur) return 'Contenu incorrect.';
  return Object.values(erreur.constraints ?? {})[0] ?? premierMessage(erreur.children ?? []);
}

// Réglages communs à l'application et aux tests.
export function configurer(app: NestExpressApplication) {
  securiser(app);
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      exceptionFactory: (erreurs) => new BadRequestException(premierMessage(erreurs)),
    }),
  );
  // Un fichier ne change jamais une fois à son adresse : les écrans le gardent en mémoire.
  const { dossier, anciennesImages } = app.get(MediasService);
  app.useStaticAssets(dossier, { prefix: '/medias', immutable: true, maxAge: '1y' });
  app.useStaticAssets(anciennesImages, { prefix: '/images', immutable: true, maxAge: '1y' });
  // Une grosse vidéo peut mettre plus que les 5 minutes habituelles à arriver.
  app.getHttpServer().requestTimeout = 60 * 60_000;
  app.useStaticAssets(CHEMINS.ecran, { prefix: '/ecran' });
  app.useStaticAssets(CHEMINS.gestion);

  // Les adresses comme /equipe n'existent que dans Angular : on lui laisse les traiter.
  const page = join(CHEMINS.gestion, 'index.html');
  app.use((req: Request, res: Response, suite: NextFunction) => {
    const angular =
      req.method === 'GET' &&
      req.accepts('html') &&
      !/^\/((api|images|medias|ecran|e)\/|tv$)/i.test(req.path) &&
      !req.path.includes('.') &&
      existsSync(page);
    if (angular) res.sendFile(page);
    else suite();
  });
}
