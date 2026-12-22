const COTE_MAX = 1920;

// Ramène l'image à une taille raisonnable avant l'envoi, sans changer ses proportions.
export async function preparerImage(fichier: File): Promise<string> {
  const adresse = URL.createObjectURL(fichier);
  try {
    const source = new Image();
    source.src = adresse;
    await source.decode();
    const reduction = Math.min(1, COTE_MAX / Math.max(source.naturalWidth, source.naturalHeight));
    const toile = document.createElement('canvas');
    toile.width = Math.max(1, Math.round(source.naturalWidth * reduction));
    toile.height = Math.max(1, Math.round(source.naturalHeight * reduction));
    const dessin = toile.getContext('2d')!;
    dessin.fillStyle = '#ffffff';
    dessin.fillRect(0, 0, toile.width, toile.height);
    dessin.drawImage(source, 0, 0, toile.width, toile.height);
    return toile.toDataURL('image/jpeg', 0.88);
  } finally {
    URL.revokeObjectURL(adresse);
  }
}
