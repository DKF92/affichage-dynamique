# Affichage dynamique

On compose une affiche (textes, images, zones), on clique sur **Valider**, et tous les écrans connectés se mettent à jour.

Technologies : **Angular** (page de saisie), **NestJS** (serveur), **PostgreSQL** (données).
La page affichée sur les écrans n'utilise pas Angular, pour rester légère.

## Démarrer (Windows)

1. Installez **Node.js**, version LTS, depuis <https://nodejs.org> (une seule fois).
2. Dans l'explorateur Windows, double-cliquez sur **`demarrer.bat`**. La première fois, l'installation prend quelques minutes.
3. La page de saisie s'ouvre. Cliquez sur **Ouvrir un écran sur cet appareil**.
4. Ajoutez un texte ou une image, placez-les, cliquez sur **Valider** : l'écran change.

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

## Composer une affiche

- **Texte**, **Image** et **Dessiner une zone** ajoutent un élément. Une zone dessinée peut rester une
  couleur, ou recevoir un texte ou une image.
- Glissez un élément pour le déplacer, tirez ses poignées pour l'agrandir, et la poignée ronde pour le
  tourner. Des lignes roses signalent les alignements ; `Ctrl` les désactive.
- Le paysage et le portrait ont chacun leur disposition. Le contenu, lui, est commun.
- Une image garde toujours ses proportions.
- Clavier : flèches pour déplacer (`Maj` pour aller plus vite), `Suppr`, `Ctrl + Z`, `Ctrl + Y`, `Ctrl + D`
  pour dupliquer.

Rien ne part aux écrans avant le clic sur **Valider**.

## Limites actuelles

- Fonctionne seulement sur le réseau local, tant que l'ordinateur est allumé.
- **Pas de mot de passe** : toute personne sur le même Wi-Fi peut changer le contenu. À ne pas utiliser
  sur un Wi-Fi public.
- La relance d'un écran sans réseau ne marche que sur l'ordinateur qui fait tourner le serveur.
  Ailleurs, les navigateurs exigent une adresse HTTPS, donc un hébergement.

## Développer

Comme pour un projet Angular habituel, dans le terminal de VS Code (menu **Terminal > New Terminal**) :

```
npm install
npm run dev
```

La page de saisie s'ouvre sur <http://localhost:4200>. Si ce port est occupé, par exemple par un autre
projet Angular, elle prend le suivant (4201…) et le terminal l'indique. `npm install` n'est à refaire que si les
bibliothèques changent. À chaque fichier enregistré, le programme concerné se recharge. Pour la page
écran, actualisez le navigateur. `Ctrl + C` arrête tout.

| Adresse | Rôle pendant le développement |
|---|---|
| <http://localhost:4200> | Page de saisie, servie par Angular |
| <http://localhost:4321> | Serveur NestJS. Sa page d'accueil renvoie vers la précédente |
| <http://localhost:4321/ecran> | Page affichée sur les écrans |

Les fichiers `.bat` sont de simples raccourcis, à double-cliquer dans l'explorateur Windows et non dans
VS Code, qui les ouvre comme du texte. `developper.bat` lance les deux commandes ci-dessus.
Fermez `demarrer.bat` avant de développer, car les deux utilisent le même serveur.

| Dossier | Contenu |
|---|---|
| `gestion/` | Page de gestion, en Angular. L'éditeur est dans `src/app/editeur/` |
| `serveur/` | Serveur NestJS |
| `ecran/` | Page affichée sur les écrans |
| `commun/` | Code partagé par `gestion` et `ecran` : format des zones, dessin de l'affiche, polices |
| `donnees/` | Base et images, créées au démarrage et non envoyées sur GitHub |

- Ajouter un type de zone (vidéo, météo…) : le décrire dans `commun/contenu.ts` et
  `serveur/src/contenu/zones.dto.ts`, puis le dessiner dans `commun/affiche.ts`.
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

1. `gestion/src/app/editeur/editeur.ts`, méthode `valider()` : envoie l'affiche au serveur.
2. `serveur/src/contenu/valider-contenu.dto.ts` et `zones.dto.ts` : NestJS vérifie la saisie avant d'aller plus loin.
3. `serveur/src/contenu/contenu.controller.ts` : reçoit la demande et la confie au service.
4. `serveur/src/contenu/contenu.service.ts` : l'enregistre dans PostgreSQL.
5. `serveur/src/direct/direct.service.ts` : l'envoie à tous les postes connectés.
6. `ecran/src/ecran.ts`, fonction `recevoir()` : l'écran affiche le nouveau contenu.
