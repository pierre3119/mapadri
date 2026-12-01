# MapAdri – le tour du monde des drapeaux

Un jeu pour les petits (à partir de 4 ans) : une jolie Terre en 3D, des drapeaux à retrouver
et un petit bonhomme qui court autour de la planète.

## Lancer le jeu

Double-cliquer sur `index.html`. C'est tout : pas d'installation, pas de serveur, pas besoin d'Internet.
Prévu pour Chrome, Edge, Firefox et Safari récents (testé avec Chrome), à la souris comme au doigt (tablette).
La voix est celle du navigateur ou de l'appareil : elle peut changer d'un appareil à l'autre.

## Les quatre modes

- **Explorer** 🔍 : on touche un pays. Son drapeau s'affiche avec sa capitale (montrée par une étoile
  sur le globe), ses habitants, sa superficie, ses langues, son continent, sa monnaie et un
  « Le savais-tu ? ». La voix lit tout à voix haute (bouton 🔊 pour réécouter).
- **Voyage** ✈️ : le petit bonhomme fait le tour du monde tout seul. Il part de France et va de pays
  en pays (en courant, ou en avion quand c'est loin). À chaque étape, quelques photos du pays défilent
  pendant que la voix donne son nom, sa capitale et son « Le savais-tu ? », puis il repart.
  Boutons ⏸️ pause, ⏮️ ⏭️ pays précédent / suivant ; on peut aussi toucher un pays pour l'y envoyer.
  Le voyage reprend là où on l'avait laissé.
- **Jouer** 🎮 : six drapeaux sont présentés, il faut toucher le bon pays sur le globe.
  Chaque pays trouvé rapporte une étoile ⭐ : feu d'artifice, la Terre tournoie puis ralentit,
  « Bravo ! Tu as gagné ! ». En cas d'erreur, le jeu dit le nom du pays touché ; à la deuxième erreur
  (ou avec l'ampoule 💡) il montre le bon endroit. On peut toucher un autre drapeau de la liste pour changer de pays.
  - 🐣 Facile : 20 grands pays très connus, et le globe se tourne tout seul vers la bonne région.
  - 🦊 Moyen : 62 pays.
  - 🦁 Expert : les 197 pays.
- **Continents** 🏆 : il faut trouver *tous* les drapeaux d'un continent (Europe, Afrique, Asie,
  Amérique du Nord, Amérique du Sud, Océanie) ou du monde entier. Le reste du monde est grisé, la liste
  des drapeaux défile en bas et un compteur indique où on en est. Les pays trouvés sont enregistrés :
  on peut s'arrêter et continuer un autre jour. Un continent terminé donne une médaille 🏅.

Sur le globe : glisser pour tourner, molette / pincer / boutons ➕ ➖ pour zoomer.
Le bouton 🛰️ (en haut à droite, dans tous les modes) passe de la carte coloriée à la vue satellite ; il reste
allumé en jaune tant que la vue satellite est active.

## Réglages (pour les parents)

Le bouton ⚙️, en haut à gauche de l'écran d'accueil, ouvre les réglages :

- **Le petit bonhomme** : « Choisir une photo » remplace la tête dessinée par celle de l'enfant.
  On fait glisser la photo et on règle le zoom pour que le visage remplisse l'ovale, puis « Valider ».
  Une image déjà détourée (PNG à fond transparent, menton en bas) est utilisée telle quelle.
  « Remettre le dessin d'origine » revient au bonhomme dessiné.
- **Les compteurs** : « Remettre à zéro » efface les étoiles, les médailles, les pays trouvés du mode
  Continents et l'étape du voyage (une confirmation est demandée). La photo et les préférences
  (son, vue satellite) sont conservées.

Tout est enregistré dans le navigateur, sur l'appareil : rien n'est envoyé sur Internet. La photo et les
compteurs sont donc propres à chaque navigateur et à chaque appareil, et disparaissent si l'on efface
les données de navigation.

Pour garder ses photos de famille à côté du jeu sans risquer de les publier, on peut les ranger dans un
dossier `mes-photos/` : il est ignoré par git (voir `.gitignore`).

## Personnaliser

- `data/countries.js` : les fiches des pays (nom, capitale, langues, monnaie, « Le savais-tu ? », niveau du jeu…).
  Le fichier se modifie avec un simple éditeur de texte.
- `data/photos.js` et le dossier `photos/` : les photos du mode Voyage (légende, auteur, licence).
  Pour changer une photo, remplacer le fichier dans `photos/` ou ajouter une ligne dans `data/photos.js`.
- `img/bonhomme_tete.svg` : la tête dessinée du petit bonhomme, utilisée tant qu'aucune photo n'a été choisie
  dans les réglages.
- Au début de `js/app.js` : `ROUND` (nombre de drapeaux par partie du mode Jouer) et `PHOTO_MS`
  (durée d'affichage d'une photo pendant le voyage).

## Auteur

MapAdri © 2026 Pierre DULOY — <https://github.com/pierre3119/mapadri>

Les données, images et bibliothèques de tiers restent la propriété de leurs auteurs (voir ci-dessous).

## Crédits

- Contours des pays et position des capitales : [Natural Earth](https://www.naturalearthdata.com/) (domaine public).
- Image de la Terre : NASA Blue Marble (domaine public).
- Drapeaux : [flagcdn.com](https://flagcdn.com) / flag-icons (licence MIT).
- Photos du mode Voyage : [Wikimedia Commons](https://commons.wikimedia.org), choisies à partir de Wikidata.
  Auteur et licence de chaque photo : voir [CREDITS-PHOTOS.md](CREDITS-PHOTOS.md) (et sous chaque photo dans le jeu).
- Population : Banque mondiale (2025). Superficies : [mledoze/countries](https://github.com/mledoze/countries) (ODbL).
- Moteur 3D : [three.js](https://threejs.org) r147 (licence MIT), dans `lib/`.
- Police : Fredoka (SIL Open Font License), dans `fonts/`.
