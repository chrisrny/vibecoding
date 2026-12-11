# Aménagement 3D

## Contexte

App web locale pour aménager une pièce de ma maison en 3D : je décris les murs dans un fichier JSON, je place, déplace et tourne des meubles à leurs vraies dimensions, et je vois le budget total. Pour moi, étudiant, dans le navigateur de mon MacBook. Pourquoi : aujourd'hui je mesure, je dessine sur papier et je déplace les meubles "dans ma tête" ; je veux tester une disposition avant de porter quoi que ce soit.

- Piège principal : la géométrie. Unités, repère, rotation, contact contre chevauchement : tout est tranché dans "Règles métier" ci-dessous. Une règle absente se demande, elle ne s'invente pas.
- Piège de l'étape IA : le modèle invente des meubles hors catalogue ou des positions impossibles. Sa réponse est une entrée non fiable : JSON validé, puis les mêmes contrôles que l'interface, puis un aperçu à confirmer.
- Tout ce qui n'est pas écrit dans ce fichier n'est pas décidé : demander au lieu d'inventer.

## Règles métier

- Longueurs en centimètres entiers, partout (fichiers, logique, tests). Une unité three.js = 1 cm, aucune conversion.
- Repère vu du dessus : `x` vers la droite, `z` vers le bas du plan, `y` vers le haut. Le sol est à `y = 0`.
- Une pièce = un polygone fermé à angles droits (rectangle, L, U, T...), donné par ses sommets dans l'ordre (sens libre, premier sommet non répété à la fin), sur la face intérieure des murs. Au moins 4 sommets, coordonnées entières positives ou nulles, pas de mur en biais, pas de sommet répété, pas de sommets alignés consécutifs, pas de côtés qui se croisent.
- Murs : épaisseur 10 cm vers l'extérieur (côté donné par l'aire signée du polygone), hauteur 250 cm. Chaque mur est une boîte prolongée de 10 cm au bout qui forme un coin saillant, sans prolongement à un coin rentrant, pour fermer les coins sans dépasser dans la pièce. Constantes dans le code, pas de réglage.
- Meuble du catalogue : `id`, `name`, `width` (selon `x` à rotation 0), `depth` (selon `z`), `height`, `priceCents`, `color` (`#RRGGBB`). Dimensions entières strictement positives, `height` au plus 250.
- Meuble placé : `catalogId`, `x`, `z` (coin min `x`, min `z` de l'emprise au sol), `rotation` parmi 0, 90, 180, 270, sens horaire vu du dessus. À 90 et 270, largeur et profondeur s'échangent. Le même meuble du catalogue peut être placé plusieurs fois.
- Aimantation pendant le glisser, axe `x` et axe `z` traités séparément : si un bord du meuble est à strictement moins de 5 cm d'un mur ou d'un bord d'un autre meuble, il s'y colle (contact exact), le plus proche gagnant et le mur en cas d'égalité ; murs et bords comptent comme des lignes entières, même sans vis-à-vis ; sinon le coin est arrondi au multiple de 5 cm le plus proche, compté depuis 0 (`Math.round(v / 5) * 5`, donc 12,5 donne 15).
- Rotation : de 90 degrés autour du centre de l'emprise. Le nouveau coin est décalé du demi-écart entre largeur et profondeur, tronqué vers zéro (`Math.trunc`), sans réaimantation : les valeurs restent entières et 4 rotations ramènent exactement au départ.
- Une position est valide si les 4 coins de l'emprise sont dans la pièce ou sur un mur, si aucun mur ne traverse l'intérieur de l'emprise, si son centre est dans la pièce (sinon un meuble posé dans le creux d'un U passerait), et si elle ne chevauche aucun autre meuble. Le contact (bord contre mur, bord contre bord) est permis ; un chevauchement d'1 cm est refusé.
- Ajout d'un meuble : à rotation 0, au premier emplacement valide en parcourant les multiples de 5 cm (comptés depuis 0) dans la boîte englobante de la pièce (`z` croissant puis `x` croissant). Aucun emplacement : message, rien n'est ajouté.
- Déplacement ou rotation refusé : le meuble reste à sa dernière position valide.
- Éditeur de pièce : dans le panneau latéral, forme "Rectangle" ou "L", largeur et profondeur de la pièce, et pour le L largeur et profondeur de l'encoche retirée au coin bas-droite (max `x`, max `z`), en cm entiers strictement positifs, encoche strictement plus petite que la pièce dans les deux sens. Sommets générés depuis (0, 0) dans le sens horaire vu du dessus, puis validés par la même lecture qu'un fichier ; le nom de la pièce est conservé. Si un meuble placé ne serait plus valide dans la nouvelle pièce, rien ne change et le message nomme les meubles en cause. Un changement de pièce est une entrée d'historique : annuler rend la pièce et les meubles d'avant.
- Annuler/Rétablir : Cmd+Z ou Ctrl+Z annule, Cmd+Maj+Z ou Ctrl+Y rétablit, boutons "Annuler" et "Rétablir". Une entrée par ajout, rotation, suppression, changement de pièce ou glisser complet (rien si le meuble n'a pas bougé), 100 entrées au plus, historique remis à zéro après une ouverture réussie. Raccourcis ignorés pendant un glisser ; la sélection est perdue quand le nombre de meubles change.
- Budget : somme des `priceCents` des meubles placés, en centimes entiers ; les prix viennent toujours du catalogue, jamais du fichier. Affichage en euros seulement à l'écran (`249,00 €`).
- Meuble personnalisé : nom non vide, mêmes règles qu'un meuble du catalogue (dimensions entières strictement positives, `height` au plus 250, `#RRGGBB`), prix saisi en euros avec au plus deux décimales (`49,99` ou `49.99`) et converti en centimes entiers sans flottant. Identifiant `perso-<nom simplifié>`, suffixé `-2`, `-3`... s'il existe déjà.
- Liste de courses : un meuble par ligne dans l'ordre du premier ajout, avec quantité, dimensions, prix unitaire et total ; export texte et CSV (séparateur `;`, décimales à virgule, cellule commençant par `= + - @` préfixée d'une apostrophe).
- Cotes : pour le meuble sélectionné, distance en cm de chaque bord au mur le plus proche en face (gauche, droite, haut, bas), mesurée au milieu de la partie du mur en vis-à-vis ; les meubles entre les deux sont ignorés ; pas de cote vers un côté sans mur en face.
- Passages : alerte quand l'écart entre deux meubles en vis-à-vis, ou entre un meuble et un mur en face, est strictement entre 0 et 80 cm (contact = pas d'alerte). Le couloir entre les deux doit être entièrement dans la pièce, sans mur ni autre meuble dedans ; un couloir coupé, même en partie, par un 3e meuble n'est pas signalé (les écarts de ce meuble le sont). Badge avec le nombre d'alertes.
- Vue 2D : bouton qui bascule entre la caméra orbitale 3D et une vue du dessus orthographique (`x` à droite, `z` vers le bas), même sélection et même glisser ; bouton pour masquer ou afficher les cotes.
- Un seul format de fichier, pour le plan comme pour la sauvegarde : `{"version": 1, "room": {"name": "...", "points": [[x, z], ...]}, "items": [{"catalogId": "...", "x": 0, "z": 0, "rotation": 0}], "customItems": [{"id": "perso-...", "name": "...", "width": 0, "depth": 0, "height": 0, "priceCents": 0, "color": "#RRGGBB"}]}`, `items` facultatif (vide par défaut quand il est absent, refusé s'il vaut `null` ou n'est pas un tableau, ignoré aux étapes 1 et 2, validé à partir de l'étape 3). `customItems` facultatif (liste vide quand il est absent, refusé s'il vaut `null` ou n'est pas un tableau ; chaque meuble est validé comme un meuble personnalisé et son id `perso-...` doit être unique). Les `catalogId` des `items` se résolvent sur le catalogue et `customItems` ; le prix vient de `customItems` pour un meuble personnalisé, du catalogue sinon. Le chargement est tout ou rien : JSON invalide, version inconnue, `catalogId` inconnu, meuble hors de la pièce ou en chevauchement, et rien n'est remplacé. Les champs inconnus sont ignorés. "À l'identique" = la sauvegarde d'un fichier rechargé est égale, en profondeur, à la sauvegarde d'origine (forme normalisée : `items` toujours présent, `customItems` présent seulement s'il y en a, meubles dans l'ordre d'ajout, aucun champ en plus).
- Interface : un bouton "Ouvrir" (`<input type="file" accept=".json">`), un bouton "Sauvegarder" (téléchargement de `amenagement.json`), un `confirm()` avant qu'"Ouvrir" remplace un aménagement qui contient des meubles placés ou personnalisés (les meubles personnalisés de la session sont remplacés par ceux du fichier, pas fusionnés). Panneau latéral : liste des meubles placés (nom, dimensions, prix ; clic = sélection, ligne sélectionnée mise en évidence), formulaire de meuble personnalisé ajouté au catalogue de la session (pas une entrée d'historique), bouton qui télécharge `liste-de-courses.csv` (avec BOM UTF-8 pour Excel) et bouton qui copie la liste en texte dans le presse-papiers. Clic sur un meuble : sélection (raycaster) ; glisser : déplacement sur le plan `y = 0`, contrôles de caméra coupés pendant le geste ; clic dans le vide : désélection ; `R` ou bouton "Tourner", `Suppr` ou Retour arrière ou bouton "Supprimer".
- Messages : une seule zone `#message` (`role="alert"`, remplie par `textContent`), remplacée à chaque message, avec la cause précise ("Plan refusé : mur en biais entre (0, 0) et (10, 5)").

## Fonctionnalités du MVP

1. Ouvrir un plan JSON : la pièce s'affiche en 3D (sol et murs), caméra orbitale ; un plan invalide affiche un message sans rien casser.
2. Ajouter un meuble du catalogue, le déplacer au sol avec aimantation, le tourner de 90 degrés, le supprimer ; les positions invalides sont refusées.
3. Sauvegarder l'aménagement dans un fichier JSON et le recharger à l'identique.
4. Voir le budget total des meubles placés.

## Non-objectifs

Ce que l'app ne fait pas, même si ça semble utile. Ne pas le proposer sans qu'on le demande.

- Pas de comptes utilisateurs, pas de connexion, pas de serveur distant à nous, pas de déploiement en ligne. Seul appel réseau permis : l'appel IA optionnel de l'étape 4.
- Aucun service payant requis : tout le MVP (étapes 1 à 3) marche sans clé d'API ni réseau. L'IA (étape 4) reste optionnelle et coupable.
- Pas de télémétrie, pas de base de données : des fichiers JSON locaux.
- Pas de framework d'interface (React, Vue...) : une page, TypeScript, DOM et three.js.
- Pas de configuration pour une valeur qui ne change jamais, pas d'abstraction "pour plus tard".
- Pas de reconnaissance automatique d'un plan (image, PDF) ; l'image du plan en calque est une extension.
- Pas de murs en biais ou courbes, pas de plusieurs pièces ni d'étages, pas de portes ni de fenêtres dans le MVP.
- Pas de logo, d'image ni de modèle 3D d'une enseigne réelle, pas de lien d'achat ni d'aspiration de catalogue. Les noms, dimensions et prix de vrais produits sont permis, relevés à la main à une date donnée. Meubles en volumes modélisés par nous ; un modèle 3D seulement sous licence libre vérifiée, source citée.
- Pas d'export image ou vidéo.
- Pas de version mobile ni tactile : navigateur de bureau seulement.
- L'IA ne génère pas d'image, n'invente pas de meuble et n'applique rien sans confirmation.

## Contraintes techniques

- App : TypeScript, Vite, three.js (addons de three.js seulement), Node 24.
- Tests : Vitest pour la logique ; `unittest` (Python 3.15, bibliothèque standard) pour le hook.
- Dépendances validées le 11/12 : `three` (MIT), `@types/three` (MIT), `vite` (MIT), `typescript` (Apache-2.0), `vitest` (MIT). Toute autre se demande avant, avec sa licence. L'étape 4 utilise `fetch` natif, pas de SDK.
- Arborescence : logique pure dans `src/core/` (n'importe ni three.js ni le DOM, c'est elle qu'on teste) ; rendu et interface dans `src/` ; catalogue dans `src/catalog.json` ; serveur local de l'étape 4 dans `server/` ; tests dans `tests/` (`*.test.ts` et `test_*.py`) ; données fictives dans `tests/fixtures/`. Un fichier par responsabilité, pas plus.
- Données : le plan de ma vraie maison vit hors du dépôt. Le dépôt ne contient que des plans fictifs ; les prix sont fictifs ou relevés sur de vrais produits.
- Lancer l'app : `npm run dev`, puis ouvrir http://localhost:5173.
- Lancer les tests : `npm test` (lance `tsc --noEmit`, puis `vitest run`, puis `python3 -m unittest discover -s tests`, enchaînés par `&&` pour que tout échec remonte), doit passer avant toute PR. Tant que `package.json` n'existe pas (avant l'étape 1) : `python3 -m unittest discover -s tests`.

## Style

- Noms dans le code en anglais ; commentaires, messages et docs en français.
- Typographie : pas d'emoji, pas de tiret long, guillemets droits dans le code.
- Commentaire seulement pour un pourquoi non évident.
- Erreurs : jamais d'échec silencieux. Dans la page, un message visible et clair (pas seulement la console) ; en ligne de commande, un message et un code de sortie non nul.
- Montants en centimes entiers, longueurs en centimètres entiers, aléatoire avec graine fixée dans les tests.

## Workflow

Le workshop est terminé (décision du 11/12) : on garde seulement ce qui sert le projet.

- `main` protégée sur GitHub : une branche par changement (`feature/...`, `fix/...`, `docs/...`), puis une PR que l'agent fusionne lui-même par l'outil de PR (jamais `gh pr merge`, le hook le bloque), sans relecture obligatoire.
- Seule condition de fusion : `npm test` vert (et `vite build` quand l'interface change).
- La logique pure de `src/core/` reste couverte par des tests Vitest ; le rendu et l'interface se vérifient à la main dans le navigateur.
- Commits au format Conventional Commits (`feat:`, `fix:`, `test:`, `docs:`, `chore:`), messages en français ; `git add` et `git commit` dans deux commandes séparées, avec des chemins explicites.
- Priorité : des tests rouges sur `main` se réparent avant tout.

## Outils

- L'agent `relecteur` et le skill `nouvelle-etape` restent disponibles, seulement sur demande.
- Hook en place : `.claude/hooks/garde-git.py` (PreToolUse sur Bash) bloque le push vers `main`, le push forcé, `gh pr merge`, `eval`, un pipe ou un here-string vers un shell, et la lecture d'un `.env` (Bash, mais aussi Read, Grep et Glob par le même script). Testé par `tests/test_garde_git.py`.

## Garde-fous

- Ne jamais lire, afficher ni commiter de fichier `.env` ou de secret (`.env.example` sans valeur est permis).
- La clé d'API ne quitte jamais le serveur local : pas dans le navigateur, pas dans le bundle (aucune variable `VITE_` pour elle), pas dans les logs.
- Le prompt envoyé à l'IA ne contient que les dimensions de la pièce, le catalogue et la demande tapée ; aucune donnée personnelle.
- Coût de l'IA : un appel par clic sur "Idées", jamais automatique ni en boucle, réponse bornée en longueur, aucun appel réel dans les tests.
- Ne jamais lancer `git push --force`, ni pousser directement sur `main`, ni fusionner une PR sans la relecture décrite dans Workflow, ni supprimer une branche distante.
- Ne jamais utiliser le mode qui saute les permissions.
- Demander avant d'installer une dépendance ou de lancer une commande qui écrit hors du dépôt.
- Pas de données personnelles réelles dans les exemples, les tests, les prompts ni les logs collés (nom, email, adresse, chemin `/Users/<prenom>`).
- Une action destructive (suppression, écrasement de fichier) passe par un aperçu et une confirmation.

## Roadmap

### Étape 0 : garde-fous
- Objectif : le circuit qualité existe avant la première ligne de code.
- Livrables : `.claude/` (agent `relecteur`, skill `nouvelle-etape`, hook `garde-git`), `tests/test_garde_git.py`, `main` protégée sur GitHub.
- Fait quand : `python3 -m unittest discover -s tests` passe, et `echo '{"tool_input": {"command": "git push origin main"}}' | python3 .claude/hooks/garde-git.py; echo $?` affiche le refus puis `2`.

### Étape 1 : la pièce en 3D
- Objectif : ouvrir un plan JSON et voir la pièce.
- Livrables : `package.json` (scripts `dev` et `test`), `tsconfig.json`, `index.html`, `src/core/plan.ts` (lecture et validation du fichier), `src/scene.ts`, `src/main.ts`, `src/example.json` (pièce en L fictive chargée au démarrage), bouton "Ouvrir", zone `#message`, `tests/plan.test.ts`, `tests/fixtures/`.
- Fait quand : `npm test` passe, dont : rectangle, L et U acceptés, dans les deux sens de parcours ; mur en biais, moins de 4 sommets, sommet répété, sommets alignés, côtés qui se croisent, coordonnée négative ou non entière et JSON invalide refusés avec un message. Démo : `npm run dev` montre la pièce d'exemple (sol et murs aux coins fermés), la caméra tourne et zoome ; "Ouvrir" sur `tests/fixtures/` charge un rectangle ; un fichier invalide affiche le message et garde la pièce précédente.

### Étape 2 : les meubles
- Objectif : placer, déplacer, tourner et supprimer des meubles sans chevauchement.
- Livrables : `src/catalog.json` (une dizaine de meubles fictifs, dont un à 199,00 €, un à 49,99 € et un à 25,00 €), `src/core/placement.ts` (aimantation, rotation, validité, premier emplacement libre), `tests/placement.test.ts`, interface de sélection, de glisser, de rotation et de suppression. Deux PR si besoin : logique pure, puis interface.
- Fait quand : `npm test` passe, dont : loin de tout bord, 12 s'aimante à 10 et 13 à 15 ; un bord à 3 cm d'un mur en x = 347 se colle à 347 ; un bord à 3 cm d'un autre meuble s'y colle ; un 200 x 90 en (100, 100) tourné devient 90 x 200 en (155, 45) ; un 75 x 40 tourné 4 fois revient à sa position de départ ; contact bord à bord accepté ; chevauchement d'1 cm refusé ; sortie d'1 cm refusée ; meuble à cheval sur le creux du L refusé ; pièce pleine : aucun emplacement. Démo : ajouter un lit et une armoire, glisser l'armoire contre le lit (elle s'y colle) puis dessus (refusé, elle reste à sa dernière position valide), tourner, supprimer.

### Étape 3 : sauvegarde et budget
- Objectif : garder un aménagement et connaître son prix.
- Livrables : `src/core/layout.ts` (sérialisation et chargement), `src/core/budget.ts`, `tests/layout.test.ts`, `tests/budget.test.ts`, boutons "Sauvegarder" et "Ouvrir".
- Fait quand : `npm test` passe, dont : sauvegarder puis recharger redonne le même état ; un fichier avec un `catalogId` inconnu ou un chevauchement est refusé sans rien changer ; meubles à 19900, 4999 et 1 centimes donnent 24900 ; un prix écrit dans le fichier est ignoré au profit du catalogue. Démo : le budget affiche 273,99 € après l'ajout des meubles à 199,00 €, 49,99 € et 25,00 €, et un fichier sauvegardé se rouvre à l'identique après rechargement de la page.

### Étape 4 (optionnelle) : idées d'aménagement par IA
- Objectif : un bouton "Idées" propose une disposition, montrée en aperçu, appliquée seulement sur confirmation.
- Fournisseur : API Messages d'Anthropic, clé personnelle payante de l'humain, appelée en `fetch` natif ; modèle le moins cher qui suffit, identifiant exact vérifié dans la documentation au début de l'étape. À faire valider par l'encadrant (le sujet exclut la dépendance à un service payant : le MVP n'en dépend pas).
- Livrables : `server/ideas.ts` (serveur `node:http` sur le port 8787, `POST /api/ideas` reçoit `{room, catalog, request}` et renvoie `{items: [...]}` ; clé `AI_API_KEY` lue dans `.env` par `process.loadEnvFile()` ; délai maximal 15 s, message visible au-delà), script `npm run server`, proxy `/api` dans la config Vite, `src/core/proposal.ts` (validation de la réponse), un fournisseur réel et un faux fournisseur pour les tests, `.env.example` sans valeur, `tests/proposal.test.ts`, champ texte facultatif à côté du bouton "Idées".
- Fait quand : `npm test` passe sans clé ni réseau, avec le faux fournisseur : JSON invalide refusé, meuble hors catalogue refusé, collision ou sortie de pièce refusée, proposition valide acceptée. Démo : sans `.env` ou sans serveur, le bouton affiche "IA non configurée" et le reste marche ; avec une clé, la proposition (un aménagement complet) s'affiche en aperçu semi-transparent, "Appliquer" remplace l'aménagement, "Annuler" rend l'état d'avant.

## Extensions (hors MVP, ne pas proposer sans demande)

Vue 2D du dessus, cotes entre meuble et mur, alerte de passage de moins de 80 cm, arc d'ouverture des portes et tiroirs, "est-ce que ça passe par la porte ?", image du plan en calque avec calibrage d'échelle, variantes comparées, annuler et rétablir, mes meubles existants à leurs dimensions, liste de courses exportable, éclairage selon l'heure, thèmes de matériaux proposés par l'IA, mode "critique mon aménagement".

## Où on en est

- Étapes 0 et 1 fusionnées (PR #1 cadrage, #2 garde-git renforcé, puis la PR de `feature/piece-3d`). La démo du "Fait quand" de l'étape 1 reste à faire par l'humain.
- Étape 2 fusionnée (PR #4 logique, #5 interface) et étape 3 fusionnée (PR #6). Leurs démos du "Fait quand" restent à faire par l'humain.
- Meubles en volumes simples (PR #8), correctifs garde-git (PR #9) et rendu réaliste (PR #10) fusionnés ; exclusion des worktrees de Vitest (PR #11).
- Extensions fusionnées : annuler/rétablir (PR #13), logique des meubles perso et de la liste de courses (PR #14), cotes et passages (PR #15 logique, #16 vue 2D), panneau latéral et sauvegarde des meubles perso (PR #17), éditeur de pièce rectangle et L (PR #19). Leurs démos restent à faire par l'humain. Toutes les extensions activées sont livrées.
- Rendu poussé (PR #20) : occlusion ambiante, contour de sélection, matériaux vernis et tissus, plinthes, vue maquette, livres et coussins. Anciens worktrees et branches locales supprimés le 11/12 (seule `feature/idees-ia` reste).
- PR #21 : glisser qui ne reconstruit que le meuble modifié, détails d'armoire, commode, bureau et chaise, éclairage plus chaud. PR #22 : 5 meubles de plus au catalogue (dimensions standard, noms génériques, prix fictifs), vue 2D sans ombre des murs.
- PR suivante : 14 produits IKEA (noms, dimensions hors tout, prix France relevés le 11/12/2026) rendus avec les volumes des meubles génériques, KALLAX en cases, veinage discret sur les meubles blancs.
- Prochaine : étape 4 (optionnelle), prête en PR brouillon #7, en attente de validation par l'encadrant.
- Reste : faire valider l'étape IA par l'encadrant. Limites connues de garde-git : `find -exec` et `xargs` vers `grep` ou `cat` ; les interpréteurs (`python3 -c`, `node -e`) ; `git show HEAD:.env` ; un `grep -r` récursif sur un sous-dossier (`grep -r clé server/`) ; un heredoc envoyé à un shell, analysé ligne à ligne ; une variable, `source` ou `"$(...)"` entre guillemets non analysés ; Grep et Glob ne voient que les noms de fichiers donnés, pas ceux que la recherche parcourt. Faux positifs connus : une commande qui nomme `.env` ou un joker sans le lire (message de commit avec `.env` entre backticks, regex `.*` en argument).

## Décisions prises en route

- 11/12 : extensions activées à la demande de l'humain : annuler/rétablir, vue 2D/cotes/passages, meubles personnalisés, liste de courses, éditeur de pièce. Origine : choix de l'humain.
- 11/12 : dépôt public, `main` protégée (PR obligatoire, admin compris, pas de push forcé). Origine : contraintes du sujet.
- 11/12 : Python stdlib et `unittest` pour le hook, pas de pytest. Origine : pytest absent, aucune dépendance à installer.
- 11/12 : écarté l'idée d'analyser les transcriptions de session : elles contiennent des enregistrements d'identifiants. Origine : inspection du format, risque sur un dépôt public.
- 11/12 : `git add` et `git commit` séparés. Origine : un hook local refuse une commande commit qui cite le nom de ce fichier.
- 11/12 : app choisie, l'aménagement 3D. La stack passe de Python stdlib à TypeScript, Vite, three.js et Vitest ; Python reste pour le hook. Origine : une app 3D dans le navigateur ne se fait pas en Python stdlib.
- 11/12 : l'IA est la dernière étape, optionnelle, derrière un serveur local qui garde la clé. Origine : le sujet interdit de dépendre d'un service payant.
- 11/12 : catalogue maison fictif en volumes simples. Origine : droits sur les noms, images et modèles des enseignes.
- 11/12 : règle levée pour les noms, dimensions et prix ; 14 produits IKEA ajoutés au catalogue à côté des meubles génériques, prix normal hors promotion relevé sur ikea.com/fr le 11/12/2026, non mis à jour. Pas de modèle 3D, d'image ni de lien de l'enseigne. Substitutions faute de fiche : EKERÖ pour un fauteuil, STEFAN pour une chaise en bois, HEMNES pour la commode, BESTÅ pour le banc TV ; chevet écarté (pas de prix France). Origine : demande de l'humain, workshop terminé.
- 11/12 : aimantation aux murs et aux meubles proches, grille de 5 cm sinon ; rotation autour du centre tronquée en entiers. Origine : relecture du cadrage, un mur réel en x = 347 était intouchable avec une grille seule, et un 75 x 40 dérivait de 5 cm après deux rotations.
- 11/12 : glisser à la souris gardé dans le MVP malgré le risque sur le temps ; pièces à angles droits de toute forme. Origine : choix de l'humain après la relecture.
- 11/12 : un seul format de fichier pour le plan et la sauvegarde. Origine : relecture, l'étape 1 ouvrait un plan sans format défini.
- 11/12 : une PR par étape et beaucoup de petits commits, au lieu de PR de moins de 200 lignes. Origine : consigne de l'humain, et la limite sautait dès l'étape 1.
- 11/12 : pas de CI. Origine : bonus facultatif du sujet, écarté par l'humain.
- 11/12 : ce fichier et `.claude/` sont versionnés malgré ma règle personnelle de ne pas laisser de trace d'outil dans un dépôt. Origine : le sujet du workshop l'impose ; exception du hook de commit limitée à ce dépôt.
- 11/12 : IA par l'API d'Anthropic avec clé payante personnelle, à faire valider par l'encadrant. Origine : choix de l'humain.
- 11/12 : l'agent commite, relit et fusionne lui-même ses PR, au lieu de l'humain. Origine : consigne de l'humain pendant le cadrage, à titre exceptionnel. Le "Fait quand" reste vérifié par l'humain.
- 11/12 : murs prolongés aux seuls coins saillants. Origine : à l'étape 1, le prolongement aux deux bouts faisait dépasser un bloc de 10 x 10 cm dans le creux d'un L ; choix de l'humain.
- 11/12 : aimantation aux lignes entières des murs et des bords de meubles, même sans vis-à-vis. Origine : choix de l'humain au plan de l'étape 2, le plus simple et ça sert de guide d'alignement.
- 11/12 : les `items` d'un fichier sont lus à partir de l'étape 3 (`layout.ts`) ; à l'étape 2, "Ouvrir" remplace la pièce et vide les meubles. Origine : choix de l'humain, le chargement est un livrable de l'étape 3.
- 11/12 : Retour arrière supprime aussi le meuble sélectionné. Origine : choix de l'humain, le MacBook n'a pas de touche Suppr.
- 11/12 : une position valide exige aussi le centre de l'emprise dans la pièce. Origine : choix de l'humain en validant le plan de l'étape 2 ; un meuble posé dans le creux d'un U avait ses 4 coins sur des murs sans qu'aucun mur ne le traverse.
- 11/12 : `"items": null` refusé comme tout `items` qui n'est pas un tableau ; seul un `items` absent vaut liste vide. Origine : relecture de l'étape 3, règle non tranchée ; décision de l'agent pendant l'absence de l'humain, qui a demandé de trancher seul.
- 11/12 : `eval` et tout shell alimenté par un pipe ou un `<<<` sont refusés d'office au lieu d'analyser leur contenu. Origine : limite connue de garde-git ; le contenu est dynamique, et le dépôt n'en a pas l'usage.
- 11/12 : le hook garde-git couvre aussi Read, Grep et Glob (même script, matcher `Read|Grep|Glob`), et `deny` énumère `**/.env`, `.env.local`, `.env.*.local`, `.env.production`, `.env.development`, `.env.test`, `.env.staging` sans `.env.*` pour que `.env.example` reste lisible. Origine : limite connue de garde-git, `.env.staging` et `server/.env` lisibles par Read.
- 11/12 : `grep -r` (et `rg`, `ag`, `git grep` avec `-u`, `--no-ignore`, `--no-index`...) est refusé seulement sans `--exclude=.env*` ou `-g '!.env*'` et quand la cible est la racine du dépôt, un parent, `*` ou absente ; les autres recherches passent. Origine : limite connue de garde-git, refuser toute recherche récursive aurait été trop intrusif.
- 11/12 : noms du hook et de ses tests en anglais, messages en français. Origine : limite connue de garde-git, règle de style.
- 11/12 : un hook de liste noire ne peut pas tout fermer ; garde-git vise les erreurs d'inattention, pas un attaquant. La vraie protection reste `.gitignore`, la protection de `main` sur GitHub et la relecture. Origine : relecture du hook, une dizaine de contournements trouvés à chaque tour.
- 11/12 : non-objectif "rendu réaliste (textures, ombres travaillées)" levé ; textures procédurales, éclairage réaliste et ombres douces autorisés sans nouvelle dépendance ni ressource externe. Origine : choix de l'humain.
- 11/12 : workshop terminé, ses règles de processus sont levées (relecture obligatoire avant fusion, test rouge montré d'abord, mode plan, PR par étape et limite de 400 lignes, preuves écrites). Restent `npm test` vert avant fusion, les tests de la logique pure, `main` protégée et le zéro trace. Origine : consigne de l'humain.
- 11/12 : vue maquette, les murs dont la caméra 3D voit la face extérieure s'abaissent à 20 cm ; plinthes de 8 x 1,5 cm qui débordent dans la pièce sans compter pour la validité. Origine : demande de l'humain de pousser le rendu au maximum, l'IA mise de côté ; décision de l'agent.
- 11/12 : meubles personnalisés sans plafond de largeur, de profondeur, de nom ni de prix autre que l'entier sûr ; seules les règles du catalogue s'appliquent. Origine : relecture, les plafonds (1000 cm, 60 caractères, 1 000 000 €) avaient été inventés ; décision de l'agent, l'humain ayant demandé de trancher seul.
- 11/12 : les meubles personnalisés seront enregistrés dans le fichier, dans un champ `customItems` facultatif (même forme qu'un meuble du catalogue, `id` en `perso-...`), validés comme le catalogue ; leur prix vient de ce champ, les autres prix toujours du catalogue. À livrer avec leur interface. Origine : relecture, un aménagement avec un meuble perso ne se serait pas rouvert ; décision de l'agent, à confirmer par l'humain.
