# Pastilles de récapitulatif au-dessus du tableau

## Objectif

Afficher, juste au-dessus du « Tableau récapitulatif » du rapport des consultations, une rangée de pastilles (cartes chiffrées) qui résument les colonnes du tableau, et qui se recalculent automatiquement dès que la période change.

## Pastilles affichées

Ligne 1 — indicateurs clés :
- Total consultations (Nouv + Anc)
- Total nouveaux
- Anciens malades
- Décès
- Garçons (M) / Filles (F)

Ligne 2 — répartition par tranche d'âge : 0-28 j, 29 j-35 m, 3-6 ans, 7-11 ans, 12-15 ans (avec le pourcentage du total sous chaque chiffre).

Comportement :
- Chaque pastille est **cliquable** : elle ouvre la liste des patients concernés (même fenêtre de détail que les chiffres du tableau).
- Les valeurs viennent de la ligne TOTAL déjà calculée, donc elles sont toujours cohérentes avec le tableau et suivent la période choisie.
- Pendant le rechargement, les pastilles montrent un état de chargement discret plutôt que de disparaître.
- Couleurs harmonieuses et contrastées, dans le style des pastilles du rapport archives (icône, barre de couleur, pourcentage).

## Portée

Les mêmes pastilles sont ajoutées, avec les indicateurs propres à chaque rapport, sur :
- Rapport des consultations
- Rapport des hospitalisations
- Rapport des mises en observation

## Détails techniques

- Nouveau composant partagé `src/components/RapportPastilles.tsx` : reçoit une liste `{ label, valeur, pourcentage?, patients?, theme }` et rend une grille responsive de cartes; le clic remonte via `onSelect`.
- `src/routes/_authenticated/rapports/consultations.tsx` : construit les pastilles à partir de `totals` (déjà mémoïsé) et réutilise `openCell` / `PatientsCellDialog` pour le drill-down. Insertion entre l'en-tête de page et la `Card` du tableau.
- `hospitalisations.tsx` et `observations.tsx` : même branchement sur leurs totaux respectifs (+ indicateurs DMS/TOM déjà calculés pour les hospitalisations).
- Aucun changement de requête ni de logique de calcul : purement présentation, alimentée par les totaux existants.
