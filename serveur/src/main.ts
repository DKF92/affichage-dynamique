import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ADRESSE_ANGULAR, guiderAccueil } from './accueil.js';
import { AppModule } from './app.module.js';
import { CHEMINS } from './chemins.js';
import { configurer } from './configurer.js';
import { adressesReseau } from './reseau/adresses.js';

// À vérifier avant d'ouvrir la base intégrée : deux serveurs ne doivent jamais l'utiliser ensemble.
function portLibre(port: number): Promise<boolean> {
  return new Promise((repondre, rejeter) => {
    const essai = createServer();
    essai.once('error', (e: NodeJS.ErrnoException) =>
      e.code === 'EADDRINUSE' ? repondre(false) : rejeter(e),
    );
    essai.listen(port, () => essai.close(() => repondre(true)));
  });
}

function ouvrirNavigateur(adresse: string) {
  if (process.env.OUVRIR && process.platform === 'win32') {
    spawn('cmd', ['/c', 'start', '', adresse], { stdio: 'ignore' }).on('error', () => {});
  }
}

async function demarrer() {
  if (existsSync(CHEMINS.env)) process.loadEnvFile(CHEMINS.env);
  const port = Number(process.env.PORT) || 4321;
  const adresse = `http://localhost:${port}`;
  const developpement = process.env.npm_lifecycle_event === 'dev'; // lancé par « npm run dev »

  if (!(await portLibre(port))) {
    console.error(
      `\nLe port ${port} est déjà utilisé : l'application est sans doute déjà démarrée.`,
    );
    console.error(`Ouvrez ${adresse}\n`);
    ouvrirNavigateur(adresse);
    process.exitCode = 1;
    return;
  }

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    forceCloseConnections: true,
  });
  guiderAccueil(app, { developpement, gestion: CHEMINS.gestion });
  configurer(app);
  app.enableShutdownHooks();
  await app.listen(port);

  console.log('\nLe serveur est démarré. Laissez cette fenêtre ouverte.\n');
  console.log(`  Saisir un contenu    : ${developpement ? ADRESSE_ANGULAR : adresse}`);
  console.log(`  Écran (ce PC)        : ${adresse}/ecran`);
  for (const ip of adressesReseau())
    console.log(`  Écran (même Wi-Fi)   : http://${ip}:${port}/ecran`);
  console.log('\nPour arrêter : Ctrl + C\n');
  ouvrirNavigateur(adresse);
}

await demarrer();
