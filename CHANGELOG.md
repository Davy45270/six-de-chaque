# Journal des versions

## Non publié

- Fin par blocage : l’écran de fin nomme le tour complet de passes et rappelle que le meilleur score gagne ; les règles le décrivent.
- Dézoomer jusqu’au cadrage complet ramène tout le plateau dans la vue, même après un glissement.
- Le pincement garde le plateau sous les doigts jusqu’au cadrage complet ; l’ordinateur expert reste dans son budget de calcul.
- Une partie terminée d’une ancienne sauvegarde reste proposée au rejeu, même si une nouvelle partie est lancée aussitôt.

## 0.2.0

- Sauvegardes selon les contrats v2, avec migration des sauvegardes v1 et vérification du journal au rejeu.
- Niveaux avancé et expert pour l’ordinateur, avec recherche déterministe, budget de nœuds et annulation dans le Worker.
- Campagne de défis, génération déterministe et solveur exact.
- Mode daltonien, avec un motif distinct par couleur.
- Parties d’exemple pour découvrir le jeu et éprouver l’import.
- Étape de préparation d’une archive reproductible en CI après les tests de bout en bout, avec sommes de contrôle, résumé de couverture et nomenclature logicielle.

## 0.1.0

- Première version jouable hors ligne, de deux à quatre joueurs, en local ou contre l’ordinateur.
- Plateau interactif et commandes au clavier, avec calcul des scores, sauvegardes locales et import et export de parties.
