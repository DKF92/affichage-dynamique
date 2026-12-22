const COTE_MAX = 1920;

export interface ImagePreparee {
  fichier: Blob;
  proportion: number; // largeur / hauteur
}

// Ramène l'image à une taille raisonnable avant l'envoi, sans changer ses proportions.
// Un logo détouré reste transparent (PNG) ; une photo devient un JPEG, bien plus léger.
export async function preparerImage(fichier: File): Promise<ImagePreparee> {
  const adresse = URL.createObjectURL(fichier);
  try {
    const source = new Image();
    source.src = adresse;
    await source.decode();
    // Certains SVG n'indiquent pas de taille.
    const largeur = source.naturalWidth || 1000;
    const hauteur = source.naturalHeight || 1000;
    const reduction = Math.min(1, COTE_MAX / Math.max(largeur, hauteur));
    const toile = document.createElement('canvas');
    toile.width = Math.max(1, Math.round(largeur * reduction));
    toile.height = Math.max(1, Math.round(hauteur * reduction));
    const dessin = toile.getContext('2d')!;
    dessin.drawImage(source, 0, 0, toile.width, toile.height);
    const type =
      fichier.type !== 'image/jpeg' && aDesTransparences(dessin, toile)
        ? 'image/png'
        : 'image/jpeg';
    const resultat = await new Promise<Blob | null>((suite) => toile.toBlob(suite, type, 0.88));
    if (!resultat) throw new Error('Image illisible');
    return { fichier: resultat, proportion: toile.width / toile.height };
  } finally {
    URL.revokeObjectURL(adresse);
  }
}

function aDesTransparences(dessin: CanvasRenderingContext2D, { width, height }: HTMLCanvasElement) {
  const { data } = dessin.getImageData(0, 0, width, height);
  for (let i = 3; i < data.length; i += 4) if (data[i] < 250) return true;
  return false;
}
