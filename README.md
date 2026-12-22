# Affichage dynamique

On saisit un contenu, on clique sur **Valider**, et tous les écrans connectés se mettent à jour.

Technologies : **Angular** (page de saisie), **NestJS** (serveur), **PostgreSQL** (données).
La page affichée sur les écrans n'utilise pas Angular, pour rester légère.

## Démarrer (Windows)

1. Installez **Node.js**, version LTS, depuis <https://nodejs.org> (une seule fois).
2. Double-cliquez sur **`demarrer.bat`**. La première fois, l'installation prend quelques minutes.
3. La page de saisie s'ouvre. Cliquez sur **Ouvrir un écran sur cet appareil**.
4. Écrivez un texte, cliquez sur **Valider** : l'écran change.

Laissez la fenêtre noire ouverte : c'est elle qui fait fonctionner l'application.
Sur Mac et Linux : `npm install`, `npm run build`, `npm start`, puis <http://localhost:4321>.

Il n'y a **pas besoin d'installer PostgreSQL** : une version intégrée (PGlite) range les données dans
`donnees/base`. Pour utiliser un vrai serveur PostgreSQL, copiez `.env.exemple` sous le nom `.env` et
renseignez `DATABASE_URL`. Les tables se créent toutes seules.

## Afficher sur une télévision, une tablette ou un téléphone

L'appareil doit être sur le même Wi-Fi que l'ordinateur. Ouvrez dans son navigateur l'adresse indiquée
en bas de la page de saisie, qui se termine par `/ecran`. Si Windows demande une autorisation pour
Node.js, acceptez pour les **réseaux privés**.

Sur l'écran, bougez la souris ou touchez l'image pour voir les boutons **Plein écran** et
**Tourner l'image** (utile pour une télévision fixée en portrait).

## Limites actuelles

- Fonctionne seulement sur le réseau local, tant que l'ordinateur est allumé.
- **Pas de mot de passe** : toute personne sur le même Wi-Fi peut changer le contenu. À ne pas utiliser
  sur un Wi-Fi public.
- La relance d'un écran sans réseau ne marche que sur l'ordinateur qui fait tourner le serveur.
  Ailleurs, les navigateurs exigent une adresse HTTPS, donc un hébergement.

## Développer

Double-cliquez sur **`developper.bat`** (ou `npm run dev`), puis ouvrez <http://localhost:4200>.
À chaque fichier enregistré dans VS Code, le programme concerné se recharge. Pour la page écran,
actualisez le navigateur. Fermez d'abord `demarrer.bat`, car les deux utilisent le même serveur.

| Dossier | Contenu |
|---|---|
| `gestion/` | Page de saisie, en Angular |
| `serveur/` | Serveur NestJS |
| `ecran/` | Page affichée sur les écrans |
| `commun/` | Code partagé par `gestion` et `ecran`, dont le dessin de l'affiche |
| `donnees/` | Base et images, créées au démarrage et non envoyées sur GitHub |

- Tests : `npm test`
- Après une modification de `serveur/src/base/schema.ts` : `npm run migration -w serveur` crée le
  fichier qui met la base à jour au prochain démarrage.

Si PowerShell refuse `npm`, écrivez `npm.cmd` à la place.

## NestJS quand on connaît Angular

| Dans Angular | Dans NestJS | Exemple ici |
|---|---|---|
| `@Injectable()` | `@Injectable()`, identique | `contenu.service.ts` |
| Service demandé dans le constructeur | Pareil | `ContenuService` reçoit `BaseService` |
| `NgModule` | `@Module()` | `app.module.ts` |
| Route vers un composant | Adresse vers une méthode : `@Controller()`, `@Post()` | `contenu.controller.ts` |
| Validateurs de formulaire | Classe « DTO » annotée | `valider-contenu.dto.ts` |
| `Observable` | `Observable`, pour le temps réel | `direct.service.ts` |

**Le trajet d'un clic sur « Valider »**, à lire dans cet ordre :

1. `gestion/src/app/app.ts`, méthode `valider()` : envoie la saisie au serveur.
2. `serveur/src/contenu/valider-contenu.dto.ts` : NestJS vérifie la saisie avant d'aller plus loin.
3. `serveur/src/contenu/contenu.controller.ts` : reçoit la demande et la confie au service.
4. `serveur/src/contenu/contenu.service.ts` : l'enregistre dans PostgreSQL.
5. `serveur/src/direct/direct.service.ts` : l'envoie à tous les postes connectés.
6. `ecran/src/ecran.ts`, fonction `recevoir()` : l'écran affiche le nouveau contenu.
