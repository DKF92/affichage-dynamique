import type { Affichage, Contenu, Ecran, Media } from './contenu';

const SILENCE_MAX = 15000; // le serveur donne un signal toutes les 5 secondes

interface ReactionsEcran {
  etat(relie: boolean): void;
  contenu(contenu: Contenu): void;
  programme(programme: { numero: string }): void; // page écran installée sur le serveur
  nonRelie(): void; // le lien ouvert sur cet écran n'est plus valable
  // Cet écran attend d'être relié : code à montrer et adresse à mettre en QR code.
  installation(installation: { code: string; adresse: string }): void;
  sansAffichage(): void; // relié, mais son affichage a été supprimé
}
interface ReactionsGestion {
  etat(relie: boolean): void;
  affichages(affichages: Affichage[]): void; // à l'ouverture, puis si la liste change
  contenu(changement: { affichage: string; contenu: Contenu }): void;
  postes(ecrans: Record<string, number>): void; // écrans connectés, par affichage
  ecrans(ecrans: Ecran[]): void; // écrans installés, à l'ouverture puis à chaque changement
  media(media: Media): void; // ajouté à la médiathèque, ou plus avancé dans sa conversion
  mediaSupprime(media: { id: string }): void;
}

// Liaison en direct avec le serveur. Elle se rétablit toute seule après une coupure.
// Retourne de quoi la fermer.
export function ouvrirDirect(
  role: 'ecran',
  reactions: ReactionsEcran,
  cle?: string | null,
): () => void;
export function ouvrirDirect(role: 'gestion', reactions: ReactionsGestion): () => void;
export function ouvrirDirect(
  role: 'ecran' | 'gestion',
  reactions: Partial<Omit<ReactionsEcran & ReactionsGestion, 'contenu'>> & {
    etat(relie: boolean): void;
    contenu(donnees: never): void;
  },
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
    ecouter('programme', reactions.programme);
    ecouter('affichages', reactions.affichages);
    ecouter('contenu', reactions.contenu);
    ecouter('postes', reactions.postes);
    ecouter('media', reactions.media);
    ecouter('media-supprime', reactions.mediaSupprime);
    ecouter('ecrans', reactions.ecrans);
    ecouter('non-relie', reactions.nonRelie);
    ecouter('installation', reactions.installation);
    ecouter('sans-affichage', reactions.sansAffichage);
    ecouter('signal');
    source.onopen = () => reactions.etat(true);
    source.onerror = () => reactions.etat(false);
  }

  connecter();
  const minuterie = setInterval(() => {
    const silencieuse = Date.now() - dernierSignal > SILENCE_MAX;
    if (source.readyState === EventSource.CLOSED || silencieuse) {
      reactions.etat(false);
      connecter();
    }
  }, 2000);
  window.addEventListener('online', connecter); // le Wi-Fi vient de revenir
  return () => {
    window.removeEventListener('online', connecter);
    clearInterval(minuterie);
    source.close();
  };
}
