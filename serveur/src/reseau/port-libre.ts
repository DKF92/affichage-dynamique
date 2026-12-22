import { createServer } from 'node:net';

// À vérifier avant d'ouvrir la base intégrée : deux serveurs ne doivent jamais l'utiliser ensemble.
export function portLibre(port: number): Promise<boolean> {
  return new Promise((repondre, rejeter) => {
    const essai = createServer();
    essai.once('error', (e: NodeJS.ErrnoException) =>
      e.code === 'EADDRINUSE' ? repondre(false) : rejeter(e),
    );
    essai.listen(port, () => essai.close(() => repondre(true)));
  });
}
