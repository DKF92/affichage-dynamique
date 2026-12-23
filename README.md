# Affichage dynamique

On compose une affiche (textes, images, vidéos, zones), on clique sur **Valider**, et les écrans connectés se mettent à jour.
On peut créer plusieurs affichages (vitrine, caisse…), chacun avec son contenu, son lien et son QR code.

Technologies : **Angular** (page de gestion), **NestJS** (serveur), **PostgreSQL** (données).
La page affichée sur les écrans n'utilise pas Angular, pour rester légère.

## Démarrer (Windows)

1. Installez **Node.js**, version LTS, depuis <https://nodejs.org> (une seule fois).
2. Dans l'explorateur Windows, double-cliquez sur **`demarrer.bat`**. La première fois, l'installation prend quelques minutes.
3. La page de gestion s'ouvre. La première fois, créez votre espace : le nom de l'entreprise, votre
   adresse e-mail et un mot de passe. Cela se fait depuis cet ordinateur uniquement.
4. Page **Écrans** : cliquez sur **Ajouter un écran** et suivez les deux étapes.
5. Page **Affichages** : cliquez sur **Modifier**, ajoutez un texte ou une image, placez-les, cliquez sur **Valider**. L'écran change.

Laissez la fenêtre noire ouverte : c'est elle qui fait fonctionner l'application.
Sur Mac et Linux : `npm install`, `npm run build`, `npm start`, puis <http://localhost:4321>.

Il n'y a **pas besoin d'installer PostgreSQL** : une version intégrée (PGlite) range les données dans
`donnees/base`. Pour utiliser un vrai serveur PostgreSQL, copiez `.env.exemple` sous le nom `.env` et
renseignez `DATABASE_URL`. Les tables se créent toutes seules.

## Installer un écran

L'écran (télévision, tablette, ordinateur, téléphone) doit être sur le même Wi-Fi que l'ordinateur.

1. Sur l'écran, ouvrez le navigateur et tapez l'adresse donnée par la page **Écrans**, bouton
   **Ajouter un écran**. Par exemple `192.168.1.20:4321/tv`.
2. L'écran montre un QR code et un code de 6 caractères, renouvelé toutes les 10 minutes.
3. Scannez le QR code avec votre téléphone, connectez-vous si besoin, vérifiez que le code est le même,
   donnez un nom à l'écran et choisissez son affichage. L'affiche apparaît aussitôt.

Sans téléphone, recopiez le code dans la page **Ajouter un écran**. L'écran s'en souvient : la fois
suivante, il montre directement son affiche. La page **Écrans** indique lesquels sont allumés, permet de
changer ce qu'ils montrent, et d'en **couper** un seul, par exemple s'il est volé ou vendu.

### Plein écran

Un navigateur ouvert normalement refuse le plein écran sans un geste : appuyez une fois sur **OK**, ou
touchez l'écran. Pour un plein écran dès l'allumage :

| Appareil | Comment faire |
|---|---|
| Ordinateur Windows | Raccourci vers `chrome.exe --kiosk http://192.168.1.20:4321/ecran/`, placé dans le dossier de démarrage (`Windows + R`, puis `shell:startup`) |
| Boîtier ou tablette Android | Une application de « kiosque », comme Fully Kiosk Browser, réglée sur la même adresse |
| iPhone, iPad | Safari, **Partager**, **Sur l'écran d'accueil**, puis relier l'écran depuis cette nouvelle icône |
| Tout appareil, application hébergée en `https` | Bouton **Installer l'application**, quand le navigateur le propose |

Pensez aussi à désactiver la mise en veille de l'appareil : la page ne peut l'empêcher qu'en `https`.

## Ouvrir un affichage avec un simple lien

Pour un essai rapide, sans installer l'écran. Dans la page **Affichages**, cliquez sur
**Lien et QR code** :

- téléphone ou tablette : scannez le QR code ;
- télévision ou ordinateur : tapez l'adresse, par exemple `192.168.1.20:4321/e/3f9a…`.

La fin de l'adresse est la clé de l'affichage : chaque lien ouvre toujours le même affichage. Plusieurs
écrans peuvent ouvrir le même lien. Si Windows demande une autorisation pour Node.js, acceptez pour les
**réseaux privés**.

Sur l'écran, bougez la souris ou touchez l'image pour voir les boutons **Plein écran** et
**Tourner l'image** (utile pour une télévision fixée en portrait).

Si le serveur s'arrête, l'écran garde sa dernière affiche (un point orange apparaît en bas à droite), puis
se met à jour seul au retour du serveur. Si l'application a été mise à jour entre-temps, il recharge sa
page une fois ; le plein écran demandé avec le bouton est alors à remettre.

Les écrans installés avant cette version montrent l'**Affichage principal**, sans rien changer. Un
administrateur peut couper un lien trop diffusé avec **Remplacer ce lien** : les écrans ouverts avec ce
lien s'arrêtent alors, ceux de la page **Écrans** continuent.

Pour essayer plusieurs écrans sur un seul ordinateur, ne dépassez pas 5 onglets dans un même navigateur :
au-delà, il fait attendre les suivants.

## Composer une affiche

- **Texte**, **Image ou vidéo**, **Médiathèque** et **Dessiner une zone** ajoutent un élément. Une zone dessinée peut rester une
  couleur, ou recevoir un texte, une image ou une vidéo.
- Glissez un élément pour le déplacer, tirez ses poignées pour l'agrandir, et la poignée ronde pour le
  tourner. Des lignes roses signalent les alignements ; `Ctrl` les désactive.
- Le paysage et le portrait ont chacun leur disposition. Le contenu, lui, est commun.
- Une image ou une vidéo garde toujours ses proportions.
- Clavier : flèches pour déplacer (`Maj` pour aller plus vite), `Suppr`, `Ctrl + Z`, `Ctrl + Y`, `Ctrl + D`
  pour dupliquer.

Rien ne part aux écrans avant le clic sur **Valider**.

## Images et vidéos

La page **Médiathèque** garde tous les fichiers de l'entreprise. Déposez-les tels quels : l'application les
convertit dans un format que tous les écrans savent lire, puis efface l'original de son dossier.

| | Formats acceptés | Converti en |
|---|---|---|
| Images | JPG, PNG, WebP, GIF, AVIF, HEIC (iPhone), SVG, TIFF, BMP, PSD… | JPG, ou PNG si l'image est transparente ; 2560 points au plus |
| Vidéos | MP4, MOV, MKV, AVI, WebM, WMV, MPG, MTS, 3GP… et images animées | MP4 (H.264), 1920 × 1080 au plus, 30 images par seconde |

- Limites : 2 Go par fichier, 30 minutes par vidéo. Les photos brutes d'appareil (RAW) et les fichiers
  protégés contre la copie ne sont pas lus.
- La conversion d'une vidéo peut prendre quelques minutes. On peut continuer à travailler pendant ce
  temps ; si l'application s'arrête, elle reprend au démarrage suivant.
- Sur les écrans, les vidéos tournent en boucle et **sans le son** : les navigateurs refusent de lancer
  seuls une vidéo sonore. Beaucoup de téléviseurs ne lisent qu'une vidéo à la fois.
- Un fichier montré par un affichage ne peut pas être supprimé.

Le convertisseur, FFmpeg (80 Mo environ), se télécharge avec `npm install` ou, à défaut, à la première
vidéo. Pour utiliser le vôtre, indiquez son chemin dans `.env` : `FFMPEG=C:\ffmpeg\bin\ffmpeg.exe`.

## Comptes et droits

| Rôle | Voir les affichages | Créer, changer, supprimer, relier ou couper un écran | Équipe, entreprise, remplacer un lien |
|---|---|---|---|
| Lecteur | oui | | |
| Éditeur | oui | oui | |
| Administrateur | oui | oui | oui |

- **Inviter** : page **Équipe**. L'application donne un lien à transmettre, valable 7 jours.
- **Mot de passe oublié** : un administrateur crée un nouveau lien dans la page **Équipe**.
- **Plus aucun administrateur ne peut entrer** : arrêtez l'application, puis lancez
  `npm run mot-de-passe -- adresse@exemple.fr`. Un lien valable une heure s'affiche.
- **Plusieurs entreprises** : ajoutez `INSCRIPTIONS=ouvertes` dans `.env`. Chacune crée son espace et ne
  voit que ses propres données.

## Limites actuelles

- Fonctionne seulement sur le réseau local, tant que l'ordinateur est allumé.
- Sur le réseau local, les échanges ne sont pas chiffrés (`http`). N'utilisez pas l'application sur un
  Wi-Fi public avant de l'héberger en `https`.
- Aucun e-mail n'est envoyé : l'application crée les liens d'invitation, à vous de les transmettre.
- La relance d'un écran sans réseau ne marche que sur l'ordinateur qui fait tourner le serveur.
  Ailleurs, les navigateurs exigent une adresse HTTPS, donc un hébergement.

## Développer

Comme pour un projet Angular habituel, dans le terminal de VS Code (menu **Terminal > New Terminal**) :

```
npm install
npm run dev
```

La page de gestion s'ouvre sur <http://localhost:4200>. Si ce port est occupé, par exemple par un autre
projet Angular, elle prend le suivant (4201…) et le terminal l'indique. `npm install` n'est à refaire que si les
bibliothèques changent. À chaque fichier enregistré, le programme concerné se recharge. Pour la page
écran, actualisez le navigateur. `Ctrl + C` arrête tout.

| Adresse | Rôle pendant le développement |
|---|---|
| <http://localhost:4200> | Page de gestion, servie par Angular |
| <http://localhost:4321> | Serveur NestJS. Sa page d'accueil renvoie vers la précédente |
| <http://localhost:4321/ecran> | Page affichée sur les écrans |

Les fichiers `.bat` sont de simples raccourcis, à double-cliquer dans l'explorateur Windows et non dans
VS Code, qui les ouvre comme du texte. `developper.bat` lance les deux commandes ci-dessus.
Fermez `demarrer.bat` avant de développer, car les deux utilisent le même serveur.

| Dossier | Contenu |
|---|---|
| `gestion/` | Page de gestion, en Angular. L'éditeur est dans `src/app/editeur/`, la liste et les liens dans `src/app/affichages/`, les écrans dans `src/app/ecrans/`, la médiathèque dans `src/app/mediatheque/` |
| `serveur/` | Serveur NestJS. La conversion des fichiers est dans `src/medias/`, l'installation des écrans dans `src/ecrans/` |
| `ecran/` | Page affichée sur les écrans : une application installable, distincte de la gestion |
| `commun/` | Code partagé par `gestion` et `ecran` : format des zones, dessin de l'affiche, polices |
| `donnees/` | Base, images et vidéos, créées au démarrage et non envoyées sur GitHub |

- Ajouter un type de zone (météo, horloge…) : le décrire dans `commun/contenu.ts` et
  `serveur/src/contenu/zones.dto.ts`, puis le dessiner dans `commun/affiche.ts`.
- Tests : `npm test`
- Après une modification de `serveur/src/base/schema.ts` : `npm run migration -w serveur` crée le
  fichier qui met la base à jour au prochain démarrage. Les comptes sont décrits dans `schema-comptes.ts`.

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
| Guard du routeur (`CanActivate`) | Guard, devant chaque adresse du serveur | `acces.guard.ts` |

**Le trajet d'un clic sur « Valider »**, à lire dans cet ordre :

1. `gestion/src/app/editeur/editeur.ts`, méthode `valider()` : envoie l'affiche au serveur.
2. `serveur/src/contenu/valider-contenu.dto.ts` et `zones.dto.ts` : NestJS vérifie la saisie avant d'aller plus loin.
3. `serveur/src/contenu/contenu.controller.ts` : reçoit la demande et la confie au service.
4. `serveur/src/contenu/contenu.service.ts` : l'enregistre dans PostgreSQL.
5. `serveur/src/affichages/affichages.service.ts`, méthode `montrer()` : l'envoie aux écrans de cet
   affichage et aux pages de gestion de l'entreprise, par `direct.service.ts`.
6. `ecran/src/ecran.ts`, fonction `recevoir()` : l'écran affiche le nouveau contenu.

## Sécurité : règles pour la suite du développement

- **Une route est fermée par défaut.** `AccesGuard` exige une connexion partout. `@Droit('publier')`
  restreint à certains rôles, `@Public()` ouvre à tous : à réserver aux cas étudiés.
- **Chaque table porte `entreprise_id`, et chaque requête filtre dessus** avec `moi.entrepriseId`, jamais
  avec une valeur envoyée par le navigateur.
- **Masquer un bouton ne protège rien** : c'est le serveur qui refuse. La page de gestion se contente de
  ne pas proposer ce qui serait refusé.
- Déjà en place : mots de passe hachés (scrypt), sessions révocables gardées sous forme d'empreinte,
  essais de connexion limités, demandes venant d'un autre site refusées, politique CSP sans script en
  ligne, journal des actions.
- **Chaque écran installé a sa propre clé**, qu'il invente lui-même et garde. La base n'en connaît que
  l'empreinte. Son code court ne sert qu'une fois, seulement tant que l'écran l'affiche, et seule une
  personne connectée peut l'accepter.
- **Pendant le développement**, la page d'Angular est ouverte au réseau local, pour que le téléphone
  puisse y arriver en scannant un QR code. N'utilisez pas `npm run dev` sur un Wi-Fi public.
- **Un fichier déposé n'est jamais montré tel quel** : seul le résultat de sa conversion part aux écrans.
  FFmpeg ne lit que les formats de la liste de `medias/ffmpeg.ts`, qui ne peuvent pas désigner d'autres
  fichiers du serveur.
- FFmpeg est distribué sous licence GPL : à prendre en compte avant de vendre une version à installer.
- À l'hébergement : renseigner `ADRESSE_PUBLIQUE` en `https`, derrière un seul serveur frontal qui remplit
  `X-Forwarded-For`. Un audit de sécurité reste nécessaire avant la vente.
