# Kevzéphyr

Un jeu de vol contemplatif. Aux commandes d'un planeur de toile, tu explores un archipel d'îles flottantes au-dessus d'une mer de nuages. Tu montes dans les thermiques, tu glisses le long des falaises au vent et tu te laisses porter par les rivières de vent.

**Jouer : https://yankamkevin.github.io/kevzephyr/** (ordinateur, tablette et téléphone)

## Le jeu

- **6 régions**, chacune avec sa lumière, de l'aube du Nid à la nuit étoilée des Récifs de Brume. Chacune est gardée par une muraille de vent.
- Fais sonner les **carillons** d'une région, puis traverse l'arche de son **sanctuaire** : il s'éveille, la muraille s'ouvre et une rivière de vent t'emporte vers la région suivante.
- Au Sommet, les cinq carillons font s'élever la **Colonne**, qui monte jusqu'à l'Œil du Zéphyr.
- À côté de l'histoire, tu peux :
  - ramasser **60 plumes** (toutes les 10 plumes, ton souffle d'élan grandit) ;
  - trouver **6 cairns** de belvédère ;
  - courir **6 parcours de couronnes** chronométrés, avec médailles d'or, d'argent et de bronze.
- Pas de mort : si tu tombes dans la brume, tu reviens à ton dernier perchoir.
- **Sensation de vol** : filets de vent qui s'allongent avec la vitesse, coup d'élan qui élargit le champ de vision, rubans de toile aux ailes, vibrations sur téléphone (carillons, sanctuaires, posés, élan ; désactivables dans les réglages).
- Le **vol libre** (une fois une partie commencée) ouvre tout le ciel, sans objectif.

### L'envol (version 1.7.0)

Quitter le perchoir devient un moment, comme dans les jeux de vol qu'on retient :

- la caméra part d'en dessous, recule et s'élève derrière le planeur, et le champ de vision s'ouvre (`src/render/envol.ts`) ;
- une rafale de filets de vent passe autour du planeur, et des traits de vitesse jaillissent des bords de l'écran ;
- un souffle monte, suivi de l'arpège de la région, et le téléphone vibre brièvement ;
- en mouvement réduit, seul le champ de vision s'ouvre un peu : la caméra ne bouge pas et les traits ne s'affichent pas.

Correctif au passage : aucune vibration n'est tentée avant le premier geste du joueur (le navigateur la refusait et le signalait).

![Avant / après : l'envol](docs/captures/envol-avant-apres.webp)

### Chaque plume compte (version 1.6.0)

- **La plume s'envole jusqu'au compteur** : un éclat de lumière là où on la prend, puis la plume tourne en arc
  avec sa traînée dorée jusqu'à son icône, qui s'illumine avec un « +1 » (`src/core/envol.ts`, `Hud.envolPlume`).
- **La jauge du souffle** : dix crans sous le compteur montrent les plumes qui manquent avant que le souffle grandisse.
- Petite vibration à chaque plume. En mouvement réduit, seul le compteur réagit.

### Un ciel habité (version 1.5.0)

- **Une volée d'oiseaux de mer** t'accompagne dès le décollage : un V d'ardoise qui glisse devant et au-dessus de toi, plane le plus souvent, bat des ailes quand tu prends de l'élan, et tourne au-dessus de l'île quand tu es posé (5 oiseaux au lieu de 11 sur un appareil à la peine).
- **Un carillon qui sonne se voit** : une onde de lumière à la couleur de la région part du carillon et te rattrape, son halo s'embrase, une gerbe d'étincelles dorées jaillit autour du planeur, et la volée salue en battant des ailes et en montant d'un coup.
- Code : `src/render/birds.ts` (placement en V, battements, suivi ; fonctions pures testées dans `tests/birds.test.ts`), onde et étincelles dans `src/render/props.ts`. Le parcours e2e vérifie que la volée suit le planeur en vol.

![Avant, après : la volée en V, puis l'onde dorée d'un carillon](docs/captures/vol-avant-apres.webp)

### Identité « cerf-volant et aquarelle » (version 1.4.0)

L'interface est faite de ce dont parle le jeu : le vent, le papier, le tissu.

- **Matière** : papier d'aquarelle rosé à grain ; les textes posés sur le ciel sont sur des lavis aux bords irréguliers, où le pigment s'accumule en séchant.
- **Lettrage** : Italiana, fine et aérienne, pour le nom du jeu, les régions et les titres ; Jost pour le texte. Les deux sont embarquées (hors ligne, sous-ensemble latin).
- **Bouton** : un ruban de tissu à bouts fendus. Le ruban d'action est corail (la seule couleur d'action), deux queues de tissu en pendent ; les rubans secondaires sont bleu ciel délavé. Les boutons du vol (carte, pause, Élan, Décoller) sont de petits cerfs-volants en losange.
- **Verbe** : « Prendre le vent ».
- **Mouvement** : au repos, tout bouge avec la brise : le cerf-volant du titre se balance, sa queue à nœuds ondule, les queues des rubans flottent, le lavis du fond dérive. Seuls des transform sont animés, les cibles ne bougent jamais sous le doigt, et tout s'arrête en mouvement réduit.
- **Palette** : papier rosé `#F6E9E4`, corail `#E88E7A`, bleu ciel `#7DB7D9`, ardoise `#3B4A63` (jetons dans `src/ui/style.css`).
- L'écran titre et l'épilogue peignent leur illustration dans la voile d'un cerf-volant ; le menu de pause est une feuille au bord déchiré, avec des onglets en rubans ; la carte est peinte au lavis.
- Feuilles de style : `src/ui/style.css` (jetons et mise en page), `src/ui/aquarelle.css` (matière), `src/ui/rubans.css` (rubans, cerfs-volants, brise) ; objets dans `src/ui/ruban.ts`.

### Premiers pas (version 1.3.0)

- **Accueil à un seul bouton**, sous le pouce (à 75 % de la hauteur) : « Prendre le vent » la première fois, « Reprendre le vol » ensuite. « Nouvelle partie » et « Vol libre » sont des boutons discrets ; « Nouvelle partie » demande un second toucher avant d'effacer la partie.
- **Un seul toucher avant de voler** : « Prendre le vent » lance le vol ; le prologue défile en bandeau pendant le vol et se relit dans le carnet.
- **Premier vol guidé** : une main fantôme touche « Décoller » (le bouton est éclairé, le reste assombri), puis montre le glisser du doigt qui fait virer. Elle ne prend aucun toucher et disparaît pour de bon après le premier virage (drapeau dans la sauvegarde, version 3).
- **Fin de l'histoire** : un titre qui change d'une partie à l'autre, une phrase qui nomme ta performance, tes chiffres, puis la prochaine récompense (plumes, cairns, or aux couronnes), en file toutes les 0,3 s.
- **Couronnes** : le résultat dit la médaille et la marche suivante (« Argent en 33,0 s. L'or est à 30,0 s. ») ; un parcours manqué dit pourquoi (posé en route, trop lent) et comment relancer.
- **Lisibilité** : une seule couleur d'action, textes à 4,5:1 au moins (verre sombre sous les textes posés sur le ciel), cibles d'au moins 44 px, carte lisible sans les couleurs (carillon sonné coché, sanctuaire endormi en creux), mouvement réduit respecté.

### Commandes

| | Clavier | Tactile | Manette |
|---|---|---|---|
| Incliner / piquer / cabrer | Flèches ou ZQSD | Bâton à gauche (où tu poses le doigt) | Stick gauche |
| Élan (consomme le souffle) | Espace | Bouton Élan | A / RT |
| Décoller d'un perchoir | E ou Entrée | Bouton Décoller | B |
| Pause, carnet | Échap ou P | Bouton ⏸ | |
| Carte | M | Bouton carte | |
| Caméra libre | C | | |

Pour se poser, il faut arriver doucement (moins de 61 km/h) et les ailes à plat. Sinon le planeur rebondit.

## Appli Android

L'APK se télécharge depuis le téléphone : <https://github.com/yankamkevin/kevzephyr/releases/latest/download/kevzephyr.apk> (l'ouvrir, puis autoriser l'installation).

- Plein écran, écran toujours allumé, icône et écran de démarrage tirés des illustrations du jeu (la volée de planeurs de l'épilogue).
- Commandes tactiles : bâton flottant à gauche, boutons Élan et Décoller à droite.
- Bouton retour :
  - en plein vol, il ouvre la pause (jamais de sortie accidentelle en plein ciel) ;
  - en pause, il reprend le vol ;
  - l'épilogue ramène au titre ;
  - au titre, il quitte l'appli.
- Quand l'appli passe derrière, le vol se met en pause, le son se coupe et la partie est sauvegardée.
- Tout est embarqué, polices comprises : l'appli marche hors ligne.

La CI (`.github/workflows/android.yml`) construit l'APK, le fait jouer au doigt sur un émulateur Android (`e2e/android.mjs` : décollage, virage au bâton tactile, bouton retour, arrière-plan, paysage) puis le publie dans les Releases à chaque fusion. Signature : secrets `ANDROID_KEYSTORE_BASE64` et `ANDROID_KEYSTORE_PASSWORD`, créés par `bash mobile/creer-cle.sh`.

## Appli iOS

Le même jeu existe en appli iPhone et iPad (Capacitor), construite et lancée sur un simulateur iPhone à chaque PR (`.github/workflows/ios.yml`, `e2e/ios.mjs`).

- **Usages d'iOS** : plein écran sans barre d'état, indicateur d'accueil discret (un premier glisser du bas ne quitte pas la partie par mégarde), interface hors de l'encoche et de la barre d'accueil (`env(safe-area-inset-*)`), pas de rebond de la page. Le **glisser depuis le bord gauche** fait ce que fait le bouton retour d'Android ; l'appli ne se ferme jamais d'elle-même (règle de l'App Store). En arrière-plan, la partie se met en pause.
- **Icône et démarrage** : `npm run mobile:icones-ios` (même source que l'icône Android).
- **Version** : `npm run mobile:ios` reprend la version de `package.json` (et le numéro de build, comme le versionCode d'Android).

```bash
npm run mobile:ios      # jeu construit -> ios/ (Mac avec Xcode pour la suite)
open ios/App/App.xcodeproj
```

**Ce qu'il reste à faire de ton côté (Kevin)** : sans compte Apple Developer (99 $ par an), l'appli n'est pas signée ; elle tourne sur le simulateur mais ne s'installe ni sur un vrai iPhone, ni sur TestFlight, ni sur l'App Store. Avec le compte, il faudra créer l'identifiant `dev.kevin.kevzephyr` dans App Store Connect et ajouter aux secrets du dépôt le certificat de distribution et une clé d'API App Store Connect ; la CI pourra alors publier sur TestFlight.

## Technique

- **TypeScript strict**, **three.js** et **Vite**, en modules courts (ESLint limite chaque fichier à 600 lignes) :
  - `core/` : mathématiques et hasard déterministe ;
  - `world/` : génération de l'archipel, relief et masse d'air ;
  - `flight/` : physique du planeur (polaire de vitesse, échange d'énergie, posé et rebond) ;
  - `game/` : règles, objectifs et événements ;
  - `save/` : sauvegarde ;
  - `bot/` : pilote automatique ;
  - `render/` : ciel, nuages, îles, planeur et caméra ;
  - `ui/`, `input/`, `audio/` : interface, commandes et sons ;
  - `app/` : l'application, qui assemble le tout.
- **Monde généré** à partir d'une graine, de façon déterministe. Les tests vérifient pour 8 graines que chaque carillon est atteignable et que rien ne coupe les trajectoires.
- **Sauvegarde versionnée** :
  - enveloppe `{v, sum, data}` avec somme de contrôle FNV-1a ;
  - un emplacement principal et un emplacement de secours ;
  - migrations entre versions et validation stricte ;
  - repli en mémoire si le stockage est bloqué ou plein ;
  - sauvegarde automatique toutes les 20 s, à chaque étape importante et à la fermeture de l'onglet.
- **Mobile d'abord** :
  - géométrie des îles fusionnée par région, végétation en instances, ombrage par couleurs de sommets ;
  - ciel et nuages dessinés par des shaders légers ;
  - résolution qui s'adapte à la fluidité mesurée (réglable : auto, haute, moyenne, économie).
- **Pilote automatique** : il joue avec les mêmes commandes qu'un joueur (incliner, piquer, élan). Il repère les thermiques, y spirale, suit les rivières de vent et termine l'histoire sur 16 graines différentes.

### Commandes de développement

```bash
npm ci
npm run dev          # serveur local
npm run typecheck    # types
npm run lint         # style
npm test             # tests unitaires et parcours complets simulés
npm run build        # version de production (dist/)
npm run e2e          # parcours complet dans Chromium (après build), captures dans captures-e2e/
npm run e2e:grille   # grille top 10 sur téléphone : accueil, 1 toucher, premier geste guidé < 10 s, cibles, contrastes, une seule couleur d'action
```

Paramètres d'URL utiles :

- `?graine=12` : un autre archipel ;
- `?bot=1&vitesse=20` : regarder le pilote automatique jouer en accéléré.

### Intégration continue

Le fichier `.github/workflows/ci.yml` fait trois étapes :

1. vérifier les types, le style, les tests et la compilation ;
2. faire jouer toute l'histoire au pilote automatique dans un vrai navigateur, puis tester la reprise de sauvegarde et l'interface tactile, et passer la grille top 10 (`scripts/grille.mjs`) ;
3. publier sur GitHub Pages.

Si une étape échoue, rien n'est publié.
