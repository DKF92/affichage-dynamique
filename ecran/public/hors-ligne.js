'use strict';
// Garde une copie de la page écran et des images pour continuer à afficher sans réseau.
// Le réseau est toujours essayé en premier, pour ne jamais servir une ancienne version par erreur.
const CACHE = 'ecran-v1';
const POLICES = [
  'inter-400',
  'inter-700',
  'montserrat-400',
  'montserrat-700',
  'oswald-400',
  'oswald-700',
  'playfair-display-400',
  'playfair-display-700',
  'pacifico-400',
];
const PAGES = [
  '/ecran/',
  '/ecran/ecran.css',
  '/ecran/ecran.js',
  ...POLICES.map((nom) => `/ecran/${nom}.woff2`),
];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PAGES)));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (
    e.request.method !== 'GET' ||
    url.origin !== location.origin ||
    url.pathname.startsWith('/api/')
  )
    return;
  e.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      try {
        const reponse = await fetch(e.request);
        // Pas de 206 : un morceau de vidéo ne se garde pas.
        if (reponse.status === 200) e.waitUntil(cache.put(url.pathname, reponse.clone()));
        return reponse;
      } catch (erreur) {
        const copie = await cache.match(url.pathname);
        if (copie) return copie;
        throw erreur;
      }
    })(),
  );
});
