// Adresse https de l'application une fois hébergée, sans « / » final. Vide sur un réseau local.
// Lue à chaque appel, car le fichier .env est chargé après les imports.
export const adressePublique = () => process.env.ADRESSE_PUBLIQUE?.replace(/\/+$/, '') || null;

export const inscriptionsOuvertes = () => process.env.INSCRIPTIONS === 'ouvertes';
