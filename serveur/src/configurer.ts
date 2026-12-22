import { BadRequestException, ValidationPipe, type ValidationError } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { CHEMINS } from './chemins.js';
import { ImagesService } from './contenu/images.service.js';

function premierMessage(erreurs: ValidationError[]): string {
  const [erreur] = erreurs;
  if (!erreur) return 'Contenu incorrect.';
  return Object.values(erreur.constraints ?? {})[0] ?? premierMessage(erreur.children ?? []);
}

// Réglages communs à l'application et aux tests.
export function configurer(app: NestExpressApplication) {
  app.useBodyParser('json', { limit: '1mb' });
  app.useBodyParser('raw', { type: ['image/jpeg', 'image/png'], limit: '20mb' });
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      exceptionFactory: (erreurs) => new BadRequestException(premierMessage(erreurs)),
    }),
  );
  app.useStaticAssets(app.get(ImagesService).dossier, {
    prefix: '/images',
    immutable: true,
    maxAge: '1y',
  });
  app.useStaticAssets(CHEMINS.ecran, { prefix: '/ecran' });
  app.useStaticAssets(CHEMINS.gestion);
}
