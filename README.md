<img src="assets/icon.svg" width="64" height="64" alt="">

# Aménagement 3D

App web locale pour aménager une pièce en 3D : on décrit les murs dans un fichier JSON, on place, déplace et tourne des meubles à leurs vraies dimensions, et on voit le budget total.

Projet du workshop « vibecoding » : le cadrage, la roadmap et les règles de travail sont dans le fichier de cadrage à la racine.

## Lancer

```bash
npm install
npm run dev     # http://localhost:5173
npm test
```

## Utiliser

- "Ouvrir" charge un plan ou un aménagement (format JSON du cadrage), "Sauvegarder" télécharge `amenagement.json`.
- Choisir un meuble puis "Ajouter" ; glisser pour déplacer (aimantation aux murs et aux meubles), `R` pour tourner, Suppr ou Retour arrière pour supprimer.
- Le budget total s'affiche dans la barre du haut.

## Idées d'aménagement (optionnel)

Tout le reste marche sans réseau ni clé. Pour activer le bouton "Idées" :

```bash
cp .env.example .env   # puis renseigner AI_API_KEY
npm run server         # serveur local sur le port 8787, la clé ne quitte pas ce serveur
```

Sans serveur ou sans clé, le bouton affiche "IA non configurée". Une proposition s'affiche en aperçu semi-transparent : "Appliquer" la garde, "Annuler" rend l'aménagement d'avant.

Les plans et les prix du dépôt sont fictifs.
