// Regroupe la page écran en un seul petit fichier, compatible avec les navigateurs de télévision.
import { createHash } from 'node:crypto';
import { cp, readFile, writeFile } from 'node:fs/promises';
import { build, context } from 'esbuild';

// Inscrit dans la page un numéro qui change avec son contenu. Le serveur le lit : un écran resté
// ouvert avec un ancien programme se recharge alors tout seul (voir ecran.ts).
const numeroter = {
  name: 'numeroter',
  setup: ({ onEnd }) =>
    onEnd(async ({ errors }) => {
      if (errors.length) return;
      const page = await readFile('public/index.html', 'utf8');
      const somme = createHash('sha256').update(page);
      for (const fichier of ['dist/ecran.js', 'dist/ecran.css']) {
        somme.update(await readFile(fichier));
      }
      const numero = somme.digest('hex').slice(0, 12);
      await writeFile(
        'dist/index.html',
        page.replace('data-programme=""', `data-programme="${numero}"`),
      );
    }),
};

const options = {
  entryPoints: ['src/ecran.ts', 'src/ecran.css'],
  bundle: true,
  minify: true,
  target: 'es2017',
  outdir: 'dist',
  loader: { '.woff2': 'file' },
  assetNames: '[name]',
  logLevel: 'info',
  plugins: [numeroter],
};

await cp('public', 'dist', { recursive: true });
if (process.argv.includes('--suivre')) await (await context(options)).watch();
else await build(options);
