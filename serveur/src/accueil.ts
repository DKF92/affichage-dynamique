import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Request, Response } from 'express';

// Pendant le développement, la page de saisie est servie par Angular et non par ce serveur.
// À appeler avant configurer(), pour passer devant une page construite plus tôt.
export function guiderAccueil(
  app: NestExpressApplication,
  options: { adresseAngular?: string; gestion: string },
) {
  const { adresseAngular, gestion } = options;
  if (!adresseAngular && existsSync(join(gestion, 'index.html'))) return;

  app.use((req: Request, res: Response, suite: () => void) => {
    if (req.method !== 'GET' || req.path !== '/') return suite();
    if (adresseAngular) return res.redirect(adresseAngular);
    res
      .status(503)
      .type('text/plain')
      .send(
        "La page de saisie n'est pas encore construite.\n\n" +
          'Pour développer : npm run dev\n' +
          "Pour utiliser l'application : npm run build, puis npm start\n",
      );
  });
}
