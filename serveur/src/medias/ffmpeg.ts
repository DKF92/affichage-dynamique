import { type ChildProcess, execFile, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { availableParallelism, constants, setPriority } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';

// FFmpeg lit et convertit les vidéos. C'est un programme à part, fourni par le paquet ffmpeg-static.
const require = createRequire(import.meta.url);
const programme = () =>
  process.env.FFMPEG || (require('ffmpeg-static') as string | null) || 'ffmpeg';

// Le paquet télécharge FFmpeg pendant « npm install ». Si cela n'a pas eu lieu (npm 12 bloque ces
// téléchargements, réseau coupé…), on le demande ici, au premier besoin.
let installation: Promise<unknown> | null = null;
export function preparerFfmpeg(): Promise<unknown> {
  if (process.env.FFMPEG || existsSync(programme())) return Promise.resolve();
  const installer = join(dirname(require.resolve('ffmpeg-static')), 'install.js');
  installation ??= promisify(execFile)(process.execPath, [installer], { timeout: 600_000 }).finally(
    () => (installation = null),
  );
  return installation;
}

// Un fichier piégé peut en désigner d'autres (listes de lecture HLS, concat…) pour faire lire au
// serveur ses propres fichiers. Seuls ces formats, qui contiennent eux-mêmes leurs images, sont lus.
const FORMATS = [
  ...['mov', 'matroska', 'avi', 'mpegts', 'mpeg', 'mpegvideo', 'asf', 'flv', 'ogg', 'mxf', 'dv'],
  ...[
    'm4v',
    'h264',
    'hevc',
    'av1',
    'ivf',
    'obu',
    'gif',
    'apng',
    'webp_pipe',
    'png_pipe',
    'jpeg_pipe',
  ],
  ...['bmp_pipe', 'psd_pipe', 'tiff_pipe', 'j2k_pipe', 'jpegxl_pipe', 'dds_pipe', 'exr_pipe'],
  ...['pcx_pipe', 'ppm_pipe', 'pgm_pipe', 'pbm_pipe', 'sgi_pipe', 'qoi_pipe', 'ico'],
];
export const entree = (fichier: string) => [
  ...['-protocol_whitelist', 'file', '-format_whitelist', FORMATS.join(',')],
  ...['-i', `file:${fichier}`],
];

const SILENCE_MAX = 300_000; // sans aucun progrès pendant 5 minutes, on abandonne

// Lance FFmpeg et retourne ce qu'il a écrit. `avancer` reçoit le nombre de secondes déjà converties.
export function lancerFfmpeg(
  options: string[],
  { arret, avancer }: { arret?: AbortSignal; avancer?: (secondes: number) => void } = {},
): Promise<{ code: number | null; texte: string }> {
  return new Promise((fini, echec) => {
    // La moitié des cœurs, en priorité basse : l'application reste vive pendant une conversion.
    const coeurs = String(Math.max(1, Math.floor(availableParallelism() / 2)));
    const processus: ChildProcess = spawn(
      programme(),
      ['-hide_banner', '-nostdin', '-progress', 'pipe:1', '-filter_threads', coeurs, ...options],
      { signal: arret, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true },
    );
    let texte = '';
    let minuterie: NodeJS.Timeout;
    const surveiller = () => {
      clearTimeout(minuterie);
      minuterie = setTimeout(() => processus.kill('SIGKILL'), SILENCE_MAX);
    };
    surveiller();
    try {
      if (processus.pid) setPriority(processus.pid, constants.priority.PRIORITY_BELOW_NORMAL);
    } catch {
      /* priorité inchangée */
    }
    let dernier = '';
    processus.stdout!.on('data', (morceau: Buffer) => {
      const temps = [...String(morceau).matchAll(/out_time_us=(\d+)/g)].at(-1)?.[1];
      if (!temps || temps === dernier) return;
      dernier = temps;
      surveiller();
      avancer?.(Number(temps) / 1e6);
    });
    processus.stderr!.on('data', (morceau: Buffer) => {
      texte = (texte + morceau).slice(0, 100_000); // le début décrit le fichier
    });
    processus.once('error', (erreur) => {
      clearTimeout(minuterie);
      echec(erreur);
    });
    processus.once('close', (code) => {
      clearTimeout(minuterie);
      fini({ code, texte });
    });
  });
}

export interface Examen {
  fixe: boolean; // une image et non une vidéo
  duree: number; // en secondes ; 0 si le fichier ne l'indique pas
  codec: string;
  pixels: string; // par exemple « yuv420p(tv, bt709, progressive) »
  largeur: number;
  hauteur: number;
  cadence: number; // images par seconde
  debit: number; // en kbit/s
  tournee: boolean;
  carres: boolean; // pixels carrés, ce qui est le cas de presque toutes les vidéos
}

// Lit la description que FFmpeg donne d'un fichier. Retourne null s'il n'y trouve aucune image.
export async function examiner(fichier: string, arret?: AbortSignal): Promise<Examen | null> {
  const { texte } = await lancerFfmpeg(entree(fichier), { arret });
  return lireExamen(texte);
}

export function lireExamen(texte: string): Examen | null {
  const format = /^Input #0, (.+), from /m.exec(texte)?.[1];
  const ligne = texte
    .split('\n')
    .find((l) => /^\s*Stream #0:\d+.*: Video: /.test(l) && !l.includes('(attached pic)'));
  const taille = ligne && /, (\d+)x(\d+)/.exec(ligne);
  if (!format || !ligne || !taille) return null;
  const temps = /Duration: (\d+):(\d+):([\d.]+)/.exec(texte);
  const [, codec, , pixels] = /: Video: (\w+)(.*?), (\w+(?:\([^)]*\))?)/.exec(ligne) ?? [];
  return {
    fixe: /_pipe$|^ico$/.test(format),
    duree: temps ? Number(temps[1]) * 3600 + Number(temps[2]) * 60 + Number(temps[3]) : 0,
    codec: codec ?? '',
    pixels: pixels ?? '',
    largeur: Number(taille[1]),
    hauteur: Number(taille[2]),
    cadence: Number(/, ([\d.]+) fps/.exec(ligne)?.[1] ?? 0),
    debit: Number(/, (\d+) kb\/s/.exec(ligne)?.[1] ?? 0),
    tournee: /displaymatrix: rotation of/.test(texte),
    carres: !/SAR (?!1:1 )\d+:\d+/.test(ligne),
  };
}
