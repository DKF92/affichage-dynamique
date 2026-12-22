import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

// Une base remplie avec la première version ne doit pas perdre l'affiche en cours.
it("transforme les anciens contenus en zones, de l'image vers le texte", async () => {
  const ancien = mkdtempSync(join(tmpdir(), 'migrations-'));
  cpSync('drizzle', ancien, { recursive: true });
  const journal = join(ancien, 'meta/_journal.json');
  const contenu = JSON.parse(readFileSync(journal, 'utf8'));
  writeFileSync(journal, JSON.stringify({ ...contenu, entries: contenu.entries.slice(0, 1) }));

  const client = await PGlite.create();
  const db = drizzle(client);
  await migrate(db, { migrationsFolder: ancien });
  await client.query(`INSERT INTO contenus (titre, message, couleur, image, positions) VALUES
    ('Promo', 'Samedi', '#112233', '/images/a.jpg', '{"portrait":{"x":50,"y":10},"paysage":null}'),
    ('Seul', '', '#ffffff', NULL, '{"portrait":null,"paysage":null}')`);
  await migrate(db, { migrationsFolder: 'drizzle' });

  const { rows } = await client.query<{ zones: any[] }>(
    'SELECT zones FROM contenus ORDER BY version',
  );
  expect(rows[0].zones.map((z) => z.id)).toEqual(['image', 'titre', 'message']);
  expect(rows[0].zones[1]).toMatchObject({
    texte: 'Promo',
    fond: '#112233',
    couleur: '#ffffff',
    tailles: null,
    places: { portrait: { y: 5, h: 14 }, paysage: { y: 71 } },
  });
  expect(rows[0].zones[2].places).toMatchObject({ portrait: { y: 19 }, paysage: { y: 85 } });
  // Tous les contenus rejoignent un seul affichage, qui garde les écrans sans clé.
  const { rows: affichages } = await client.query(
    `SELECT DISTINCT nom, sans_cle, length(cle) AS cle FROM affichages
     JOIN contenus ON affichage_id = affichages.id`,
  );
  expect(affichages).toEqual([{ nom: 'Affichage principal', sans_cle: true, cle: 12 }]);
  expect(rows[1].zones).toHaveLength(1);
  expect(rows[1].zones[0]).toMatchObject({
    couleur: '#111111',
    fond: null,
    places: { paysage: { y: 33, h: 34 } },
  });
  await client.close();
}, 60_000);
