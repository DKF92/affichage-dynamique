import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { parentPort, workerData } from 'node:worker_threads';

// Décode une photo d'iPhone (HEIC). Le calcul est long : il se fait dans un fil séparé, pour que le
// serveur continue de répondre pendant ce temps. Voir conversion.ts.
const lire = createRequire(import.meta.url)('heic-decode');
const { width, height, data } = await lire({ buffer: await readFile(workerData as string) });
parentPort!.postMessage({ width, height, data }, [data.buffer]);
