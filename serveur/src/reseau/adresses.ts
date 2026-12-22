import { networkInterfaces } from 'node:os';

// Adresses de cet ordinateur sur le réseau local, sans les cartes réseau virtuelles.
export function adressesReseau(): string[] {
  const virtuelle = /vethernet|virtualbox|vmware|wsl|docker|^br-|loopback/i;
  return Object.entries(networkInterfaces())
    .filter(([nom]) => !virtuelle.test(nom))
    .flatMap(([, liste]) => liste ?? [])
    .filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))
    .map((a) => a.address);
}
