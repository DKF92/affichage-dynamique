import { networkInterfaces } from 'node:os';
import type { Request } from 'express';
import { adressePublique } from '../reglages.js';

// Adresses de cet ordinateur sur le réseau local, sans les cartes réseau virtuelles.
export function adressesReseau(): string[] {
  const virtuelle = /vethernet|virtualbox|vmware|wsl|docker|^br-|loopback/i;
  return Object.entries(networkInterfaces())
    .filter(([nom]) => !virtuelle.test(nom))
    .flatMap(([, liste]) => liste ?? [])
    .filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))
    .map((a) => a.address);
}

// Où un écran peut ouvrir l'application.
export function adressesEcrans(req: Request): string[] {
  const publique = adressePublique();
  if (publique) return [publique];
  return adressesReseau().map((ip) => `http://${ip}:${req.socket.localPort}`);
}

// Adresse de la page de gestion à donner à un autre appareil : lien d'invitation, QR code d'un écran.
export function adressePourAutrui(req: Request): string {
  const publique = adressePublique();
  if (publique) return publique;
  const demandee = new URL(`http://${req.headers.host}`);
  const locale = ['localhost', '127.0.0.1', '[::1]'].includes(demandee.hostname);
  const hote = (locale && adressesReseau()[0]) || demandee.hostname;
  // En développement, Angular sert la page de gestion sur un autre port.
  const { ADRESSE_GESTION } = process.env;
  const port = ADRESSE_GESTION ? new URL(ADRESSE_GESTION).port : demandee.port;
  return `http://${hote}${port && `:${port}`}`;
}
