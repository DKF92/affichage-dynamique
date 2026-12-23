// Lance le serveur, la page de saisie et la page écran, avec rechargement automatique.
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import concurrently from 'concurrently';

function libreSur(port, hote) {
  return new Promise((repondre) => {
    const essai = createServer();
    // Une adresse absente de l'ordinateur (IPv6 désactivé) ne bloque pas le port.
    essai.once('error', (e) => repondre(e.code !== 'EADDRINUSE' && e.code !== 'EACCES'));
    essai.listen(port, hote, () => essai.close(() => repondre(true)));
  });
}
async function portLibre(port) {
  for (const hote of ['127.0.0.1', '::1', '0.0.0.0', '::']) {
    if (!(await libreSur(port, hote))) return false;
  }
  return true;
}

if (existsSync('.env')) process.loadEnvFile('.env');
const port = Number(process.env.PORT) || 4321;

// Le serveur garde un port fixe : deux serveurs ne doivent jamais ouvrir la même base.
if (!(await portLibre(port))) {
  console.error(`\nLe port ${port} est déjà utilisé, sans doute par cette même application.`);
  console.error('Fermez son autre fenêtre (demarrer.bat ou un autre terminal), puis relancez.\n');
  process.exit(1);
}

// La page de saisie prend 4200, ou le premier port libre qui suit.
let portGestion = 4200;
while (portGestion === port || !(await portLibre(portGestion))) portGestion++;
if (portGestion !== 4200) {
  console.log(`\nLe port 4200 est occupé : la page de saisie utilisera ${portGestion}.\n`);
}

const { result } = concurrently(
  [
    {
      name: 'serveur',
      command: 'npm run dev -w serveur',
      env: { PORT: String(port), ADRESSE_GESTION: `http://localhost:${portGestion}` },
      prefixColor: 'green',
    },
    {
      name: 'gestion',
      // Ouvert au réseau local : le téléphone qui scanne le QR code d'un écran arrive sur cette page.
      command: 'npm run dev -w gestion -- --host 0.0.0.0',
      // Angular lit aussi PORT : on lui donne le sien, et celui du serveur sous un autre nom.
      env: { PORT: String(portGestion), PORT_SERVEUR: String(port) },
      prefixColor: 'blue',
    },
    { name: 'ecran', command: 'npm run dev -w ecran', prefixColor: 'magenta' },
  ],
  { killOthersOn: ['failure'] },
);
result.catch(() => (process.exitCode = 1));
