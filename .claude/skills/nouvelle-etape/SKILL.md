---
name: nouvelle-etape
description: "Démarre une étape de la roadmap de CLAUDE.md : branche, test qui échoue d'abord, code, relecture, PR. À utiliser quand on commence une nouvelle étape ou fonctionnalité."
---

1. Relis l'étape dans la roadmap de CLAUDE.md, en particulier son « Fait quand ».
2. Passe en mode plan : le plan liste les fichiers, les tests et l'ordre de travail. Attends la validation de l'humain avant d'écrire quoi que ce soit.
3. Pars d'une branche propre : `git switch main && git pull`, puis `git switch -c feature/<nom-court>`.
4. Écris d'abord les tests qui traduisent le « Fait quand ». Lance-les avec `npm test` (tant que `package.json` n'existe pas : `python3 -m unittest discover -s tests`) et montre l'échec (sortie exacte). Commite les tests rouges (`test: ...`).
5. Écris le code minimal jusqu'à ce que ces tests passent, puis relance la suite complète. Commite par petits morceaux cohérents (un commit par comportement qui passe), pas un seul gros commit en fin d'étape.
6. Lance l'agent `relecteur`. Traite tous les points BLOQUANT et À CORRIGER ; si tu en écartes un, justifie-le.
7. Termine par un résumé pour un humain : ce qui change, comment vérifier le « Fait quand » à la main, ce qui n'est pas testé. Le rendu 3D se vérifie par la démo du « Fait quand », faite par l'humain.
8. Pousse la branche et ouvre la PR. Relis toi-même le diff complet de la PR, puis fusionne-la par l'outil de PR (jamais `gh pr merge`), seulement si `npm test` est vert et que les points du relecteur sont traités. Exception décidée par l'humain le 11/12, voir Workflow dans CLAUDE.md.

Pour committer, fais `git add` et `git commit` dans deux commandes séparées : un hook local refuse une commande de commit dont le texte contient le nom du fichier de cadrage. Message au format Conventional Commits (`feat: ...`, `fix: ...`, `test: ...`).
