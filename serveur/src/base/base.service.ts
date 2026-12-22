import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { Injectable, Logger, type OnApplicationShutdown, type OnModuleInit } from '@nestjs/common';
import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePg } from 'drizzle-orm/node-postgres';
import { migrate as migrerPg } from 'drizzle-orm/node-postgres/migrator';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import { migrate as migrerPglite } from 'drizzle-orm/pglite/migrator';
import pg from 'pg';
import { CHEMINS } from '../chemins.js';

// Avec DATABASE_URL : un vrai serveur PostgreSQL. Sans : PGlite, un PostgreSQL intégré à
// l'application, rangé dans un dossier. Les requêtes sont les mêmes dans les deux cas.
@Injectable()
export class BaseService implements OnModuleInit, OnApplicationShutdown {
  private readonly journal = new Logger('Base');
  private fermer?: () => Promise<void>;
  db!: PgDatabase<PgQueryResultHKT>;

  async onModuleInit() {
    const migrationsFolder = CHEMINS.migrations;
    if (process.env.DATABASE_URL) {
      const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
      pool.on('error', (e) => this.journal.error(`Liaison avec PostgreSQL perdue : ${e.message}`));
      this.fermer = () => pool.end();
      const db = drizzlePg(pool);
      await migrerPg(db, { migrationsFolder });
      this.db = db;
      this.journal.log('Serveur PostgreSQL (DATABASE_URL)');
    } else {
      const dossier = join(process.env.DOSSIER_DONNEES ?? CHEMINS.donnees, 'base');
      mkdirSync(dossier, { recursive: true });
      const client = await PGlite.create(dossier);
      this.fermer = () => client.close();
      const db = drizzlePglite(client);
      await migrerPglite(db, { migrationsFolder });
      this.db = db;
      this.journal.log(`PostgreSQL intégré (${dossier})`);
    }
  }

  async onApplicationShutdown() {
    await this.fermer?.();
  }
}
