# Présentation (5 min) : Aménagement 3D

Objectif : montrer comment on a gardé la main sur l'agent (et où on l'a perdue), preuves à l'appui.

## 1. L'idée et la démo (1 min 30)

- **En une phrase** : une app web locale en 3D pour tester l'aménagement d'une pièce à ses vraies dimensions (murs en JSON, meubles déplaçables sans chevauchement, budget total en direct), pour moi avant de déplacer des vrais meubles.
- **Lancer** : `npm run dev` puis ouvrir `http://localhost:5173`.
- **Déroulé de la démo ("Fait quand" étapes 1 à 3 + rendu réaliste)** :
  1. Au démarrage : pièce en L en 3D avec parquet, plâtre, éclairage d'intérieur et ombres douces ; tourner et zoomer à la souris.
  2. Cliquer "Ouvrir" sur `tests/fixtures/rectangle.json` (charge le rectangle), puis sur `tests/fixtures/mur-biais.json` (affiche le message d'erreur exact et garde la pièce).
  3. Ajouter "Lit double" (199,00 EUR), "Table basse" (49,99 EUR) et "Chaise" (25,00 EUR) : vérifier le budget à **273,99 EUR**.
  4. Glisser un meuble contre un autre (il se colle à moins de 5 cm), puis dessus (refusé, il reste en place), presser `R` (rotation 90°), puis Retour arrière (suppression).
  5. Cliquer "Sauvegarder", recharger la page, rouvrir `amenagement.json` : même pièce, mêmes meubles, même budget.
- **Tests en une commande** : `npm test` (`tsc --noEmit`, 128 tests Vitest, 10 tests Python unittest).

## 2. Le cadrage (1 min)

- **Le départ** : `CLAUDE.md` commité avant la première ligne de code (`d390fa1`, PR #1) avec contexte, règles métier en cm entiers, MVP, non-objectifs, garde-fous et roadmap chiffrée.
- **Le déclic** : la relecture du cadrage avant de coder a soulevé deux bugs géométriques invisibles sur le papier :
  - un mur réel à `x = 347` cm était intouchable avec une grille de 5 cm seule -> ajout de l'aimantation aux murs et meubles à moins de 5 cm (`45ae42f`) ;
  - un meuble `75 x 40` dérivait de 5 cm après deux rotations -> rotation autour du centre tronquée en entiers (`45ae42f`).
- **Les ajouts en route** (`git log --oneline -- CLAUDE.md`, 24 décisions datées du 11/12) :
  - murs prolongés aux seuls coins saillants (`d557401`), sinon un bloc 10x10 cm dépassait dans le creux d'un L ;
  - centre de l'emprise dans la pièce (`7caf182`), sinon un meuble passait dans le creux d'un U ;
  - levée explicite du non-objectif "rendu réaliste" (`6c4236f`) à la fin, sans aucune nouvelle dépendance ni ressource externe.

## 3. Les outils dans `.claude/` (1 min)

1. **Agent `relecteur` (`.claude/agents/relecteur.md`)**
   - *Rôle* : contexte neuf, lecture seule, relit le diff et lance les tests avant chaque PR.
   - *Pourquoi* : briser les angles morts de l'agent qui vient d'écrire le code.
   - *Preuve* : **6 bloquants et 26 points à corriger** trouvés sur 11 passes, dont 2 failles serveur sur PR #7 (crash `ECONNRESET`, clé d'API dépensable depuis un autre site -> `e52206e`) et 4 failles dans le hook sur PR #9 (`c01a64b`, `ea2f1a7`).
2. **Skill `nouvelle-etape` (`.claude/skills/nouvelle-etape/SKILL.md`)**
   - *Rôle* : procédure répétable (branche, test rouge montré, code minimal, relecteur, PR).
   - *Pourquoi* : ne pas compter sur la mémoire de l'agent d'une étape à l'autre.
   - *Preuve* : suivi sur toutes les étapes (22 commits `test:` avant les `feat:`/`fix:` dans `git log --oneline`).
3. **Hook `garde-git.py` (`.claude/hooks/garde-git.py` + `.claude/settings.json`)**
   - *Rôle* : bloque mécaniquement (code 2) `git push` vers `main`, `--force`, `gh pr merge`, `eval`, pipes vers un shell et accès aux `.env` (Bash, Read, Grep, Glob).
   - *Pourquoi* : une règle écrite dans `CLAUDE.md` peut être oubliée ; un hook impose la barrière.
   - *Preuve* : `echo '{"tool_input": {"command": "git push origin main"}}' | python3 .claude/hooks/garde-git.py; echo $?` renvoie le refus et `2` ; 10 tests unittest dans `tests/test_garde_git.py`.

## 4. Ce qui a marché, ce qui a raté (1 min)

- **Chiffres** : 38 prompts, 87 commits sur `main`, 11 PR (9 fusionnées + 1 correctif + 1 brouillon #7 pour l'étape 4 en attente de l'encadrant), 6 bloquants attrapés par le relecteur, 2 limites de 5 h atteintes.
- **Ce qui a marché** : la combinaison cadrage géométrique chiffré + TDD + relecteur neuf. Aucune régression de collision même après refonte complète du rendu 3D (PR #8 puis PR #10, 60 FPS sur M4).
- **Ce qui a raté** : deux limites de quota 5 h atteintes (car le relecteur héritait d'un gros modèle -> corrigé par `b347247`), et un excès d'autonomie laissé à l'agent (mode accès complet + exception de fusion) qui a repoussé la relecture humaine et les démos manuelles.

## 5. Réponses prêtes aux questions (30 s)

- **Qu'est-ce que l'agent a inventé ?** En mon absence, la règle `"items": null` refusé (`cea1f40`), les déclarations `server/node.d.ts` à la main sur la PR brouillon #7, et l'absence de borne haute sur les coordonnées (`1e300` passe).
- **Quel test pourrait passer sans rien prouver ?** `tests/furniture.test.ts:45` (`length > 1` volume, qui passerait avec deux boîtes quelconques, repéré par le relecteur de la PR #8).
- **Première ligne à ajouter au `CLAUDE.md` demain ?** Fixer explicitement le modèle de chaque sous-agent dès l'étape 0 et interdire toute exception au mode permissions par défaut / fusion humaine.
- **Qu'est-ce que je n'ai pas relu ?** Honnêtement : les diffs des étapes 2, 3 et du rendu pendant mon absence ; ils ont été relus par des agents en contexte neuf, mais la relecture humaine finale et les démos manuelles restent à ma charge.
