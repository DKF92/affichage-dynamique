# Affichage dynamique

On saisit un contenu, on clique sur **Valider**, et tous les écrans connectés se mettent à jour.

## Démarrer (Windows)

1. Installez **Node.js**, version LTS, depuis <https://nodejs.org> (une seule fois).
2. Double-cliquez sur **`demarrer.bat`** dans le dossier du projet. La page de saisie s'ouvre.
3. Cliquez sur **Ouvrir un écran sur cet appareil** et placez les deux fenêtres côte à côte.
4. Écrivez un texte, cliquez sur **Valider** : l'écran change.

Laissez la fenêtre noire ouverte : c'est elle qui fait fonctionner l'application.

Depuis le terminal de VS Code (ou sur Mac et Linux) : `node serveur.js`, puis ouvrez <http://localhost:4321>.

## Afficher sur une télévision, une tablette ou un téléphone

L'appareil doit être sur le même Wi-Fi que l'ordinateur. Ouvrez dans son navigateur l'adresse indiquée
en bas de la page de saisie, qui se termine par `/ecran`. Si Windows demande une autorisation pour Node.js,
acceptez pour les **réseaux privés**.

Sur l'écran, bougez la souris ou touchez l'image pour voir les boutons **Plein écran** et **Tourner l'image**
(utile pour une télévision fixée en portrait).

## Ce que fait cette version

- Un seul contenu à la fois : titre, message, image et couleur.
- Aperçus paysage et portrait pendant la saisie, avec une position du texte propre à chaque format.
- L'image n'est jamais déformée ni coupée. Un texte trop long rétrécit, et une alerte s'affiche.
- Rien ne part vers les écrans avant le clic sur **Valider**.
- Si la liaison est coupée, l'écran garde son contenu puis se met à jour au retour.

## Limites actuelles

- Fonctionne seulement sur le réseau local, tant que l'ordinateur est allumé.
- **Pas de mot de passe** : toute personne sur le même Wi-Fi peut changer le contenu. À ne pas utiliser sur un Wi-Fi public.
- L'installation comme application et la relance d'un écran sans réseau ne marchent que sur l'ordinateur
  qui fait tourner le serveur. Ailleurs, les navigateurs exigent une adresse HTTPS, donc un hébergement.

## Pour le développement

| Fichier | Rôle |
|---|---|
| `serveur.js` | Garde le contenu validé et le diffuse à tous les postes |
| `public/affiche.js` | Dessine l'affiche, pour l'aperçu comme pour l'écran |
| `public/gestion.*` | Page de saisie |
| `public/ecran.*` | Page affichée sur les écrans |
| `public/direct.js` | Liaison en direct avec le serveur |
| `donnees/` | Contenu et images enregistrés (créé au démarrage, non envoyé sur GitHub) |

Tests : `node --test`. Aucune dépendance à installer.
