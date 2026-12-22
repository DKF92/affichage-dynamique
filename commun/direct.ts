import type { Contenu } from './contenu';

interface Reactions {
  contenu(contenu: Contenu): void;
  postes?(nombre: { ecrans: number }): void;
  etat(relie: boolean): void;
  nonRelie?(): void; // la clé de l'écran est absente ou n'est plus valable
}

// Liaison en direct avec le serveur. Elle se rétablit toute seule après une coupure.
// Retourne de quoi la fermer.
export function ouvrirDirect(
  role: 'ecran' | 'gestion',
  reactions: Reactions,
  cle?: string | null,
): () => void {
  let source: EventSource;
  let dernierSignal: number;

  function connecter() {
    if (source) source.close();
    dernierSignal = Date.now();
    source = new EventSource(
      '/api/direct?role=' + role + (cle ? '&cle=' + encodeURIComponent(cle) : ''),
    );
    const ecouter = <T>(nom: string, suite?: (donnees: T) => void) =>
      source.addEventListener(nom, (e) => {
        dernierSignal = Date.now();
        if (suite) suite(JSON.parse((e as MessageEvent).data));
      });
    ecouter('contenu', reactions.contenu);
    ecouter('postes', reactions.postes);
    ecouter('non-relie', reactions.nonRelie);
    ecouter('signal');
    source.onopen = () => reactions.etat(true);
    source.onerror = () => reactions.etat(false);
  }

  connecter();
  const minuterie = setInterval(() => {
    const silencieuse = Date.now() - dernierSignal > 40000;
    if (source.readyState === EventSource.CLOSED || silencieuse) {
      reactions.etat(false);
      connecter();
    }
  }, 5000);
  return () => {
    clearInterval(minuterie);
    source.close();
  };
}
