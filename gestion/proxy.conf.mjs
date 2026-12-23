// Pendant le développement, Angular transmet ces adresses au serveur NestJS.
const target = `http://localhost:${process.env.PORT_SERVEUR || 4321}`;

export default {
  '/api': { target },
  '/images': { target },
  '/medias/': { target },
  '/ecran/': { target },
};
