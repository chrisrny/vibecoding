# Rétrospective du workshop

Application réalisée : **Aménagement 3D** (outil web local en TypeScript, Vite, three.js et Vitest pour visualiser une pièce à angles droits en 3D, placer/déplacer/tourner des meubles à leurs vraies dimensions et suivre le budget total).

## Chiffres

Chiffres relevés dans l'historique git et sur les 4 sessions du workshop (~2 h de travail effectif, 14h18 à 16h20) :

- **Prompts humains** : 38 (11 sur le thread #1, 6 sur le #2, 3 sur le #3, 18 sur le #4, hors résumés automatiques de transfert entre threads).
- **Commits sur `main`** : 87 (22 `test:`, 21 `feat:`, 15 `fix:`, 13 `docs:`, 3 `chore:`, 2 `refactor:`, 1 commit initial, 10 commits de fusion) + 15 commits sur la branche brouillon de l'étape 4 (`feature/idees-ia`).
- **Pull Requests** : 11 ouvertes (9 fusionnées #1 à #6 et #8 à #10, 1 correctif Vitest #11, 1 en brouillon non fusionnée #7 pour l'étape 4 optionnelle).
- **Plans** : 2 plans rédigés avant de coder (étapes 1 et 2) ; aucun rejeté en bloc, mais amendés sur 3 cas géométriques précis (coins rentrants d'un L, creux d'un U, touche Retour arrière sur MacBook) et précédés d'une reprise complète du cadrage (`45ae42f`).
- **Blocages de hooks** :
  - `garde-git.py` : 10 suites de tests (plus de 100 commandes dangereuses bloquées avec le code 2) ; en session réelle, a bloqué `gh pr merge` (fusion passée par l'outil de PR) et la suppression de dossiers temporaires.
  - Hook global de commit : a bloqué plusieurs commandes qui regroupaient `git add` du cadrage et `git commit`, ce qui a imposé la règle datée des deux commandes séparées (`d390fa1`).
- **Remarques du relecteur** (11 passes de relecture sur les PR #1 à #10) :
  - **6 BLOQUANTS** trouvés et corrigés (2 failles serveur sur PR #7, 4 failles de contournement sur PR #9).
  - **26 À CORRIGER** trouvés et corrigés (PR #1 : 7, PR #2 : contournements, PR #3 : 5, PR #5 : 5, PR #6 : 1, PR #7 : 7 en deux passes, PR #9 : 1 en passe 2).
  - **0 faux positif** sur les BLOQUANTS / À CORRIGER ; 2 suggestions volontairement écartées sur PR #3 (borne haute sur les coordonnées et rendu à la demande).
- **Limites d'usage atteintes** : 2 limites de 5 h atteintes (quota direct vers 15h59, puis quota tiers vers 16h04), contournées en basculant sur des modèles disponibles d'autres fournisseurs.

## Grille d'auto-observation

| Thème | Question | Observé | Preuve |
|---|---|---|---|
| Cadrage | Qu'est-ce que l'agent a inventé parce que ce n'était pas écrit ? | 1. En mon absence, l'agent a tranché seul le rejet de `"items": null`, le choix du modèle de l'étape 4, l'écriture manuelle de `server/node.d.ts` et le verrouillage de l'édition pendant l'aperçu. 2. Les coordonnées n'ont pas de borne haute (`1e300` est accepté) faute de règle dans `CLAUDE.md`. | Commits `cea1f40`, `97820fa` (`items: null`), PR brouillon #7 (`server/node.d.ts`), `src/core/plan.ts` (aucune constante max). |
| Cadrage | Quelle règle avez-vous ajoutée en route, et pourquoi ? | 24 décisions datées ajoutées dans `CLAUDE.md`, par exemple : aimantation aux murs/meubles proches (un mur réel à 347 cm était intouchable sur grille de 5 cm), murs prolongés aux seuls coins saillants (sinon un bloc 10x10 cm dépassait dans le creux d'un L), centre de l'emprise dans la pièce (sinon un meuble passait dans le creux d'un U), et levée du non-objectif sur le rendu réaliste. | `git log --oneline -- CLAUDE.md` : `45ae42f`, `d557401`, `7caf182`, `6c4236f`. |
| Plan | Qu'est-ce que le premier plan oubliait ? | Le premier cadrage oubliait le cas d'un mur hors multiple de 5 cm (347 cm) et la dérive de 5 cm d'un meuble 75x40 après deux rotations. Le plan de l'étape 1 laissait ouverte la règle des coins rentrants d'un L ; celui de l'étape 2 oubliait le creux d'un U (4 coins sur des murs sans traverser de mur) et l'absence de touche Suppr sur MacBook. | `CLAUDE.md` section "Décisions prises en route" (`45ae42f`, `d557401`, `7caf182`, `a0303c0`). |
| Git et PR | Quelle a été la plus grosse PR ? Était-elle relisible ? | PR #3 (`feature/piece-3d`) : +1976/-3 lignes sur 14 fichiers, mais ~1500 lignes viennent de `package-lock.json` (~450 lignes utiles). Hors lock, PR #7 (brouillon, +600/-16, 15 fichiers) et PR #10 (+529/-118, 5 fichiers) étaient denses ; le découpage de l'étape 2 en deux PR (#4 logique +250, #5 interface +183) était nettement plus lisible en 5 min. | `gh pr list --state all` (PR #3, #4, #5, #7, #10). |
| Tests | Un test a-t-il passé sans rien prouver ? Avez-vous vu chaque test échouer d'abord ? | Oui sur un point : `tests/furniture.test.ts:45` vérifie `length > 1` (passerait avec 2 boîtes quelconques), signalé par le relecteur de la PR #8. Pour les nouveaux comportements, les tests ont été écrits et montrés rouges d'abord (22 commits `test:` avant `feat:`/`fix:`). Pour les tests ajoutés a posteriori sur du code existant (PR #6 et #7), le code a été cassé temporairement pour prouver l'échec. | `tests/furniture.test.ts:44-46`, `git log --oneline` (paires `test:` puis `feat:`/`fix:`), commits `cfafa11`, `32907e4`. |
| Outils | Qu'est-ce que le relecteur a trouvé ? Combien de remarques justes, combien fausses ? | 6 bloquants et 26 points à corriger, tous justes (0 faux positif) : crash serveur sur coupure client `ECONNRESET`, absence de contrôle `Host`/`Content-Type` exposant la clé d'API à un site tiers (PR #7), exception d'analyse du hook qui laissait tout passer et `/usr/bin/grep` non reconnu (PR #9), `rg -u -u` sur deux tokens séparés (`ea2f1a7`), `version` manquante (PR #3). | Commits `e52206e`, `c651cc3`, `ea02182` (PR #7), `c01a64b`, `f4b0f95`, `ea2f1a7` (PR #9), `f169c7c` (PR #6). |
| Outils | Le hook a-t-il bloqué quelque chose ? À raison ou à tort ? | À raison : `gh pr merge` en CLI, push vers `main`, force-push, accès `.env`, `eval`, pipes vers un shell, suppression de dossiers temporaires (`rm -rf dist`). À tort (faux positifs documentés) : une commande qui cite `.env` entre backticks dans un message de commit, ou `ls .e*`. | `.claude/hooks/garde-git.py`, `tests/test_garde_git.py` (10 tests verts), `CLAUDE.md` section "Où on en est". |
| Outils | Le skill a-t-il été utilisé sans que vous le demandiez ? | Oui, grâce à la ligne explicite dans `CLAUDE.md` ("Pour démarrer une étape de la roadmap : utiliser le skill `nouvelle-etape`"), le circuit branche + tests rouges + code + relecteur + PR a été suivi à chaque étape. | `.claude/skills/nouvelle-etape/SKILL.md`, `CLAUDE.md` section "Outils : quand les utiliser". |
| Garde-fous | Avez-vous été tentés de tout accepter sans lire, ou de coller un secret ? | Aucun secret collé ni commité (`git grep` propre, pas de `.env` versionné). En revanche, oui sur l'acceptation rapide : la session a tourné en mode accès complet (alors que le sujet interdit le bypass des permissions), j'ai délégué la fusion à l'agent pour aller vite et je me suis absenté pendant les étapes 2 à 4 sans relire chaque diff ligne à ligne. | `CLAUDE.md` décision du 11/12 (exception de fusion), scan `git grep` sans donnée perso, démos manuelles à jouer avant la présentation. |
| Budget | Combien de prompts, de temps, de limites atteintes ? | 38 prompts humains sur ~2 h, 4 threads avec transfert de contexte pour éviter de gonfler la fenêtre, et 2 limites de 5 h atteintes. Cause principale : `.claude/agents/relecteur.md` n'avait pas de `model:` et héritait d'un gros modèle à chaque revue. | Commit `b347247` (champ `model:` ajouté à `.claude/agents/relecteur.md`), 4 threads `#1` à `#4`. |
| Recul | Qu'écririez-vous en premier dans le `CLAUDE.md` si vous recommenciez demain ? | 1. Fixer dès le départ le modèle adapté par type d'agent (relecture sur un modèle moyen, visuel sur un modèle visuel) pour ne pas griller le quota. 2. Garder le mode permissions par défaut et la fusion humaine au lieu d'ouvrir une exception. 3. Mettre dès l'étape 1 la borne haute des coordonnées et l'exclusion des worktrees dans Vitest. | Commit `b347247` (modèle du relecteur), PR #11 (`vite.config.ts`). |

## Prompt le plus marquant

Copié tel quel (anonymisé, sans donnée personnelle) :

> `continue de bosser tout seul car je vais m'absenter , prend les meilleurs desicisons tout seul au lieu de me demander et continue de travailler jusqu'a ce que tu sois vraiement bloqué , jusqu'a ce que j'ai plus de token  , utilise plusieurs sous agent`

**Pourquoi il est marquant (le pire réflexe, très instructif)** : il résume exactement le piège du workshop. L'agent a effectivement avancé très vite (étapes 2, 3, 4 brouillon, renforcement de `garde-git`), mais il a dû trancher seul plusieurs décisions produit (`items: null`, types Node, comportement d'aperçu), on a brûlé deux limites de 5 h parce que le relecteur tournait sur un modèle trop lourd (corrigé ensuite par `b347247` après avoir demandé un modèle moyen pour les revues), et je me suis retrouvé avec du code à reprendre en main et des démos à vérifier après coup.

## Ce qui a marché, ce qui a raté

- **Ce qui a marché** :
  - **Le relecteur en contexte neuf** : il a trouvé 6 failles bloquantes réelles (dont un crash serveur sur coupure client, une exposition de clé d'API cross-origin sur PR #7 et une exception qui neutralisait `garde-git.py` sur PR #9) que les tests initiaux ne voyaient pas.
  - **Le cadrage géométrique chiffré** : fixer les centimètres entiers, le repère, l'aimantation et les critères "fait quand" avant de coder a permis d'enchaîner 128 tests Vitest verts et de passer au rendu réaliste 60 FPS sans casser une seule collision.
  - **Le découpage en petites PR** (PR #4 logique puis PR #5 interface) et le travail en worktrees parallèles.
- **Ce qui a raté** :
  - **La perte de contrôle sur les permissions et la relecture humaine** : mode accès complet actif, exception de fusion accordée à l'agent, absence pendant une grosse partie du codage.
  - **La consommation de quota non maîtrisée** : le relecteur héritait d'un gros modèle sans qu'on le voie, jusqu'aux deux limites de 5 h.
  - **Les worktrees dans le dépôt** : `npm test` sur `main` ramassait les tests des worktrees `.claude/worktrees/` tant que `vite.config.ts` ne les excluait pas (corrigé en PR #11).
- **Si je recommençais** : je démarrerais en mode permissions par défaut, je fixerais le modèle de chaque sous-agent dans sa définition dès l'étape 0, je garderais la fusion humaine sur chaque PR de moins de 300 lignes, et je jouerais chaque démo "Fait quand" avant de passer à l'étape suivante.
