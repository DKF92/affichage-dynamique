// Plein écran, veille et boutons de réglage.

// Anciens navigateurs de télévision et iPad : mêmes fonctions, sous un autre nom.
interface AnciennePage extends HTMLElement {
  webkitRequestFullscreen?: () => void;
}
interface AncienDocument extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => void;
}
interface InvitationInstaller extends Event {
  prompt(): Promise<unknown>;
}

const page = document.documentElement as AnciennePage;
const doc = document as AncienDocument;
const enPleinEcran = () => Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
// Installée comme application, la page s'ouvre déjà en plein écran.
const installee = () =>
  matchMedia('(display-mode: fullscreen)').matches ||
  matchMedia('(display-mode: standalone)').matches ||
  (navigator as { standalone?: boolean }).standalone === true;

function entrer() {
  if (page.requestFullscreen) page.requestFullscreen().catch(() => {});
  else if (page.webkitRequestFullscreen) page.webkitRequestFullscreen();
}
function sortir() {
  if (doc.exitFullscreen) doc.exitFullscreen().catch(() => {});
  else if (doc.webkitExitFullscreen) doc.webkitExitFullscreen();
}

// L'appareil ne doit pas s'éteindre tout seul. N'existe qu'en https.
function resterAllume() {
  if (document.visibilityState !== 'visible' || !navigator.wakeLock) return;
  navigator.wakeLock.request('screen').catch(() => {});
}

export function suivrePleinEcran(reglages: HTMLElement) {
  const bouton = document.getElementById('plein-ecran')!;
  const installer = document.getElementById('installer')!;
  bouton.hidden = !page.requestFullscreen && !page.webkitRequestFullscreen; // iPhone
  bouton.onclick = () => (enPleinEcran() ? sortir() : entrer());

  // Les boutons apparaissent au moindre geste, puis disparaissent.
  let minuterie: number | undefined;
  function montrer() {
    reglages.hidden = false;
    document.body.style.cursor = 'auto';
    clearTimeout(minuterie);
    minuterie = window.setTimeout(() => {
      reglages.hidden = true;
      document.body.style.cursor = 'none';
    }, 4000);
  }
  ['mousemove', 'touchstart', 'keydown'].forEach((e) => window.addEventListener(e, montrer));
  montrer();

  // Les flèches d'une télécommande passent d'un bouton à l'autre.
  window.addEventListener('keydown', (e) => {
    const sens = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
    if (!sens) return;
    const boutons = Array.from(reglages.querySelectorAll('button')).filter((b) => !b.hidden);
    const actuel = boutons.indexOf(document.activeElement as HTMLButtonElement);
    const suivant = actuel < 0 ? 0 : (actuel + sens + boutons.length) % boutons.length;
    boutons[suivant]?.focus();
  });

  // Un navigateur interdit le plein écran sans un geste : le premier, n'importe où, suffit. Une seule
  // fois, pour laisser sortir ceux qui le veulent.
  function premierGeste(e: Event) {
    if (e instanceof KeyboardEvent && e.key !== 'Enter' && e.key !== ' ') return;
    window.removeEventListener('click', premierGeste, true);
    window.removeEventListener('keydown', premierGeste, true);
    if (!reglages.contains(e.target as Node) && !enPleinEcran() && !installee()) entrer();
  }
  window.addEventListener('click', premierGeste, true);
  window.addEventListener('keydown', premierGeste, true);

  // En https, le navigateur propose d'installer la page comme une application.
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installer.hidden = false;
    installer.onclick = () => {
      installer.hidden = true;
      (e as InvitationInstaller).prompt();
    };
  });

  resterAllume();
  document.addEventListener('visibilitychange', resterAllume);
}
