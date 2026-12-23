import { encode } from 'uqr';

// Dessin d'un QR code, à mettre en noir dans un carré blanc de `taille` points de côté. La marge
// blanche est comprise : sans elle, certains téléphones ne le lisent pas.
export function traceQr(texte: string): { taille: number; trace: string } {
  const { size, data } = encode(texte, { ecc: 'M', border: 4 });
  let trace = '';
  data.forEach((ligne, y) =>
    ligne.forEach((noir, x) => {
      if (noir) trace += `M${x} ${y}h1v1h-1z`;
    }),
  );
  return { taille: size, trace };
}
