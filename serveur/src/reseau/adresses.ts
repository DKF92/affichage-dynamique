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

// Adresse de la page de gestion à mettre dans un lien destiné à quelqu'un d'autre.
export function adressePourAutrui(req: Request): string {
  const publique = adressePublique() ?? process.env.ADRESSE_GESTION; // la seconde en développement
  if (publique) return publique;
  const { hostname } = new URL(`http://${req.headers.host}`);
  const locale = ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
  return (locale && adressesEcrans(req)[0]) || `http://${req.headers.host}`;
}
