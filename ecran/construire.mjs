// Regroupe la page écran en un seul petit fichier, compatible avec les navigateurs de télévision.
import { cp } from 'node:fs/promises';
import { build, context } from 'esbuild';

const options = {
  entryPoints: ['src/ecran.ts', 'src/ecran.css'],
  bundle: true,
  minify: true,
  target: 'es2017',
  outdir: 'dist',
  loader: { '.woff2': 'file' },
  assetNames: '[name]',
  logLevel: 'info',
};

await cp('public', 'dist', { recursive: true });
if (process.argv.includes('--suivre')) await (await context(options)).watch();
else await build(options);
