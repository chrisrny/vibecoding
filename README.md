<img src="assets/icon.svg" width="64" height="64" alt="">

# Aménagement 3D

App web locale pour aménager une pièce en 3D : on décrit les murs dans un fichier JSON, on place, déplace et tourne des meubles à leurs vraies dimensions, et on voit le budget total.

- Pièces à angles droits (rectangle, L, U...) avec murs extérieurs et rendu d'intérieur (parquet, plâtre, éclairage, ombres douces).
- Catalogue de 10 meubles modélisés en volumes avec matériaux procéduraux, aimantation aux murs et aux meubles, rotation par pas de 90° et contrôle de collisions.
- Sauvegarde et rechargement JSON à l'identique, calcul du budget total en centimes entiers.
- Annuler et rétablir, vue 2D du dessus avec cotes aux murs et alerte des passages de moins de 80 cm.
- Meubles personnalisés (dimensions et prix saisis), enregistrés dans le fichier ; liste de courses exportable en CSV ou copiée en texte.

## Lancer

```bash
npm install
npm run dev     # http://localhost:5173
npm test
```

Les plans et les prix du dépôt sont fictifs.
