import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

// scrypt est fourni par Node.js. Réglage conseillé par l'OWASP : 128 Mo de mémoire par essai,
// ce qui rend les essais en masse très coûteux.
const COUT = { N: 2 ** 17, r: 8, p: 1 };
const LONGUEUR = 32;

function calculer(motDePasse: string, sel: Buffer, { N, r, p }: typeof COUT): Promise<Buffer> {
  return new Promise((repondre, rejeter) =>
    scrypt(
      motDePasse.normalize('NFKC'),
      sel,
      LONGUEUR,
      { N, r, p, maxmem: 256 * N * r },
      (erreur, cle) => (erreur ? rejeter(erreur) : repondre(cle)),
    ),
  );
}

export async function hacher(motDePasse: string): Promise<string> {
  const sel = randomBytes(16);
  const cle = await calculer(motDePasse, sel, COUT);
  // Le réglage est gardé avec l'empreinte, pour pouvoir le renforcer plus tard.
  return ['scrypt', COUT.N, COUT.r, COUT.p, sel.toString('base64'), cle.toString('base64')].join(
    '$',
  );
}

// Comparée quand le compte n'existe pas, pour que la réponse prenne le même temps.
const LEURRE = `scrypt$${COUT.N}$${COUT.r}$${COUT.p}$${randomBytes(16).toString('base64')}$${randomBytes(LONGUEUR).toString('base64')}`;

export async function verifier(motDePasse: string, empreinte: string | null | undefined) {
  const [, N, r, p, sel, cle] = (empreinte ?? LEURRE).split('$');
  const calculee = await calculer(motDePasse, Buffer.from(sel, 'base64'), {
    N: Number(N),
    r: Number(r),
    p: Number(p),
  });
  return timingSafeEqual(calculee, Buffer.from(cle, 'base64')) && Boolean(empreinte);
}

const FRAGMENTS = /mot ?de ?passe|password|azerty|qwerty|bonjour|admin|0?123456789?|(.)\1{2,}/gi;

// Retourne ce qui ne va pas, ou null. La longueur est déjà vérifiée par les DTO.
export function motDePasseFaible(motDePasse: string, email: string): string | null {
  const debut = email.split('@')[0].toLowerCase();
  let reste = motDePasse.toLowerCase();
  if (debut.length >= 3) reste = reste.replaceAll(debut, '');
  reste = reste.replace(FRAGMENTS, '');
  return reste.length < 8
    ? 'Ce mot de passe est trop facile à deviner. Essayez une phrase de quelques mots.'
    : null;
}

export const nouveauJeton = () => randomBytes(32).toString('base64url');
export const empreinteJeton = (jeton: string) => createHash('sha256').update(jeton).digest('hex');
