import type { Contenu } from './contenu';

interface Reactions {
  contenu(contenu: Contenu): void;
  postes?(nombre: { ecrans: number }): void;
  etat(relie: boolean): void;
}

// Liaison en direct avec le serveur. Elle se rétablit toute seule après une coupure.
export function ouvrirDirect(role: 'ecran' | 'gestion', reactions: Reactions) {
  let source: EventSource;
  let dernierSignal: number;

  function connecter() {
    if (source) source.close();
    dernierSignal = Date.now();
    source = new EventSource('/api/direct?role=' + role);
    const ecouter = <T>(nom: string, suite?: (donnees: T) => void) =>
      source.addEventListener(nom, (e) => {
        dernierSignal = Date.now();
        if (suite) suite(JSON.parse((e as MessageEvent).data));
      });
    ecouter('contenu', reactions.contenu);
    ecouter('postes', reactions.postes);
    ecouter('signal');
    source.onopen = () => reactions.etat(true);
    source.onerror = () => reactions.etat(false);
  }

  connecter();
  setInterval(() => {
    const silencieuse = Date.now() - dernierSignal > 40000;
    if (source.readyState === EventSource.CLOSED || silencieuse) {
      reactions.etat(false);
      connecter();
    }
  }, 5000);
}
