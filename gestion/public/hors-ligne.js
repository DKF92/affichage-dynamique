// Efface la copie hors ligne laissée dans le navigateur par la version 0.1 de l'application.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(Promise.all([caches.delete('affichage-v1'), self.registration.unregister()]));
});
