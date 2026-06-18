# Plan — Exéat selon motif de sortie

## Objectif
Dans la boîte de dialogue d'exéat (`ExeatDialog` dans `src/routes/_authenticated/hospitalisations/$id.tsx`), adapter les champs affichés selon le motif sélectionné :
- Si motif = **Décès** : afficher un champ **Circonstances du décès** (zone de texte) et **masquer** le champ "Traitement de sortie".
- Sinon : comportement actuel (Résumé de sortie + Traitement de sortie).

## Changements

1. **`src/routes/_authenticated/hospitalisations/$id.tsx`**
   - Étendre l'état `f` du `ExeatDialog` avec `death_circumstances: ""`.
   - Conditionner l'affichage dans le JSX :
     - Si `f.discharge_reason === "Décès"` : afficher textarea "Circonstances du décès" (lié à `death_circumstances`) à la place de "Traitement de sortie".
     - Sinon : afficher "Traitement de sortie" comme aujourd'hui.
   - Lors de la sauvegarde :
     - Si Décès : enregistrer les circonstances dans `discharge_treatment` (réutilisation du champ existant, pas de migration DB) et vider/ignorer le traitement. Alternative : concaténer dans `discharge_summary` avec un préfixe « Circonstances : ».
   - À l'affichage du bloc Exéat (carte "Exéat"), si `discharge_reason === "Décès"` : remplacer le libellé "Traitement de sortie" par "Circonstances du décès" pour la valeur stockée.

## Détails techniques
- Pas de modification de schéma : on réutilise la colonne `discharge_treatment` qui sert de stockage pour les circonstances du décès. Le libellé d'UI change selon le motif.
- Si tu préfères une colonne dédiée `death_circumstances` en base, dis-le et j'ajoute une migration.

## Question ouverte
Stockage : réutiliser `discharge_treatment` (recommandé, zéro migration) ou créer une nouvelle colonne `death_circumstances` ?
