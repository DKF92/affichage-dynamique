'use strict';
// Liaison en direct avec le serveur. Elle se rétablit toute seule après une coupure.
function ouvrirDirect(role, { contenu, postes, etat }) {
  let source;
  let dernierSignal;

  function connecter() {
    if (source) source.close();
    dernierSignal = Date.now();
    source = new EventSource('/api/direct?role=' + role);
    const ecouter = (nom, suite) => source.addEventListener(nom, (e) => {
      dernierSignal = Date.now();
      if (suite) suite(JSON.parse(e.data));
    });
    ecouter('contenu', contenu);
    ecouter('postes', postes);
    ecouter('signal');
    source.onopen = () => etat(true);
    source.onerror = () => etat(false);
  }

  connecter();
  setInterval(() => {
    const silencieuse = Date.now() - dernierSignal > 40000;
    if (source.readyState === EventSource.CLOSED || silencieuse) {
      etat(false);
      connecter();
    }
  }, 5000);
}

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/hors-ligne.js').catch(() => {});
