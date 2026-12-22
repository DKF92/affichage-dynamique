// npm run mot-de-passe -- adresse@exemple.fr
// Dernier recours, quand aucun administrateur ne peut plus se connecter : affiche un lien pour
// choisir un nouveau mot de passe. Il faut avoir accès à l'ordinateur qui héberge l'application.
import { existsSync } from 'node:fs';
import { NestFactory } from '@nestjs/core';
import { and, eq, isNotNull } from 'drizzle-orm';
import { AppModule } from './app.module.js';
import { BaseService } from './base/base.service.js';
import { utilisateurs } from './base/schema-comptes.js';
import { CHEMINS } from './chemins.js';
import { ComptesService } from './comptes/comptes.service.js';
import { adressePublique } from './reglages.js';
import { portLibre } from './reseau/port-libre.js';

async function creerLien() {
  if (existsSync(CHEMINS.env)) process.loadEnvFile(CHEMINS.env);
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) throw new Error("Indiquez l'adresse : npm run mot-de-passe -- adresse@exemple.fr");
  const port = Number(process.env.PORT) || 4321;
  // La base intégrée ne supporte qu'un programme à la fois.
  if (!process.env.DATABASE_URL && !(await portLibre(port))) {
    throw new Error("Arrêtez d'abord l'application (Ctrl + C dans sa fenêtre), puis recommencez.");
  }
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  try {
    const [compte] = await app
      .get(BaseService)
      .db.select({ id: utilisateurs.id })
      .from(utilisateurs)
      .where(and(eq(utilisateurs.email, email), isNotNull(utilisateurs.motDePasse)));
    if (!compte) throw new Error(`Aucun compte avec l'adresse ${email}.`);
    const jeton = await app.get(ComptesService).creerLien(compte.id, 3600_000);
    console.log("\nDémarrez l'application, puis ouvrez ce lien (valable une heure) :\n");
    console.log(`  ${adressePublique() ?? `http://localhost:${port}`}/bienvenue#${jeton}\n`);
  } finally {
    await app.close();
  }
}

await creerLien().catch((e: Error) => {
  console.error(`\n${e.message}\n`);
  process.exitCode = 1;
});
