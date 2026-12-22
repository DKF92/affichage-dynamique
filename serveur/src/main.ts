import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { guiderAccueil } from './accueil.js';
import { AppModule } from './app.module.js';
import { CHEMINS } from './chemins.js';
import { configurer } from './configurer.js';
import { portLibre } from './reseau/port-libre.js';
import { adressesReseau } from './reseau/adresses.js';

function ouvrirNavigateur(adresse: string) {
  if (process.env.OUVRIR && process.platform === 'win32') {
    spawn('cmd', ['/c', 'start', '', adresse], { stdio: 'ignore' }).on('error', () => {});
  }
}

async function demarrer() {
  if (existsSync(CHEMINS.env)) process.loadEnvFile(CHEMINS.env);
  const port = Number(process.env.PORT) || 4321;
  const adresse = `http://localhost:${port}`;
  const adresseAngular = process.env.ADRESSE_GESTION; // fournie par outils/developper.mjs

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
    bodyParser: false, // voir securite.ts
  });
  guiderAccueil(app, { adresseAngular, gestion: CHEMINS.gestion });
  configurer(app);
  app.enableShutdownHooks();
  await app.listen(port);

  console.log('\nLe serveur est démarré. Laissez cette fenêtre ouverte.\n');
  console.log(`  Page de gestion      : ${adresseAngular ?? adresse}`);
  console.log(`  Écran (ce PC)        : ${adresse}/ecran`);
  for (const ip of adressesReseau())
    console.log(`  Écran (même Wi-Fi)   : http://${ip}:${port}/ecran`);
  console.log('\nPour arrêter : Ctrl + C\n');
  ouvrirNavigateur(adresse);
}

await demarrer();
