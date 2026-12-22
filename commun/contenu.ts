// Ce que le serveur envoie aux postes. À garder identique à serveur/src/contenu/contenu.service.ts.
export type Format = 'portrait' | 'paysage';
export type Position = { x: number; y: number } | null;

export interface Contenu {
  version: number;
  titre: string;
  message: string;
  couleur: string;
  image: string | null;
  positions: Record<Format, Position>;
}
