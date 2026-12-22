'use strict';
// Garde une copie des pages et des images pour continuer à afficher sans réseau.
// Le réseau est toujours essayé en premier, pour ne jamais servir une ancienne version par erreur.
const CACHE = 'affichage-v1';
const PAGES = ['/', '/ecran', '/style.css', '/affiche.js', '/direct.js', '/gestion.js', '/ecran.js',
  '/manifest.webmanifest', '/icone-192.png'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PAGES)));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const reponse = await fetch(e.request);
      if (reponse.ok) e.waitUntil(cache.put(url.pathname, reponse.clone()));
      return reponse;
    } catch (erreur) {
      const copie = await cache.match(url.pathname);
      if (copie) return copie;
      throw erreur;
    }
  })());
});
