// Versions acceptées par Angular 22 (voir "engines" dans package.json).
const [majeure, mineure] = process.versions.node.split('.').map(Number);
const acceptee =
  majeure >= 26 || (majeure === 24 && mineure >= 15) || (majeure === 22 && mineure >= 23);
if (!acceptee) {
  console.log(`\nVotre version de Node.js (${process.versions.node}) ne convient pas.`);
  console.log('Installez la version LTS actuelle depuis https://nodejs.org puis relancez.\n');
  process.exit(1);
}
