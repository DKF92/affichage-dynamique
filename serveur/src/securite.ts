import type { NestExpressApplication } from '@nestjs/platform-express';
import express, { type NextFunction, type Response } from 'express';
import helmet from 'helmet';
import type { Requete } from './comptes/acces.guard.js';
import { SessionsService } from './comptes/sessions.service.js';
import { adressePublique } from './reglages.js';

// Une autre page web ne doit pas pouvoir agir à la place d'une personne connectée (CSRF).
function vientDailleurs(req: Requete): boolean {
  const site = req.headers['sec-fetch-site']; // absent en http sur le réseau local
  if (site) return site !== 'same-origin' && site !== 'none';
  const { origin, host } = req.headers;
  if (!origin || origin === adressePublique()) return false;
  return !URL.canParse(origin) || new URL(origin).host !== host;
}

// À appeler en premier. Le serveur doit être créé avec { bodyParser: false }.
export function securiser(app: NestExpressApplication) {
  const https = adressePublique() !== null;
  if (https) app.set('trust proxy', 1); // l'hébergeur transmet la vraie adresse des visiteurs

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"], // styles des composants Angular
          imgSrc: ["'self'", 'data:', 'blob:'],
          mediaSrc: ["'self'", 'blob:'],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          frameAncestors: ["'self'"],
        },
      },
      // Ces protections n'existent qu'en https.
      strictTransportSecurity: https,
      crossOriginOpenerPolicy: https,
      originAgentCluster: https,
    }),
  );

  const sessions = app.get(SessionsService);
  app.use('/api', (req: Requete, res: Response, suite: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && vientDailleurs(req)) {
      return res.status(403).json({ statusCode: 403, message: 'Demande refusée.' });
    }
    sessions.lire(req).then((moi) => {
      req.moi = moi;
      suite();
    }, suite);
  });

  // Seules les personnes connectées peuvent envoyer de gros fichiers.
  const petit = express.json({ limit: '20kb' });
  const grand = express.json({ limit: '1mb' });
  const image = express.raw({ type: ['image/jpeg', 'image/png'], limit: '20mb' });
  app.use('/api', (req: Requete, res: Response, suite: NextFunction) =>
    (req.moi ? grand : petit)(req, res, suite),
  );
  app.use('/api/images', (req: Requete, res: Response, suite: NextFunction) =>
    req.moi ? image(req, res, suite) : suite(),
  );
}
