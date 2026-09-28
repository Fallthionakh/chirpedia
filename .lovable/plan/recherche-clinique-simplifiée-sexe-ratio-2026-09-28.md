# Recherche clinique simplifiée + sexe ratio

## Ce qui change pour l'utilisateur
Le formulaire de la Recherche clinique ne garde que ces champs :

1. **Affection / diagnostic**, un champ multicritère. Il cherche dans tous les dossiers, actuels et archivés. Plusieurs termes sont possibles, séparés par un espace ou une virgule, et chaque terme doit être présent. Les abréviations (HO, fx, DE…) et les fautes légères sont reconnues, et 30 suggestions au maximum s'affichent.
2. **Type de période** : Intervalle de dates (Du / Au), Année ou Date précise.
3. **Âge** : âge min et âge max, en années.
4. **Tranche d'âge**.

Tous les autres champs sont retirés : Type, Données, Sexe, Localité, Provenance, Motif, Groupe d'affections, Intervention, Chirurgien, Prise en charge, Statut et Issue d'hospitalisation, Complication. La recherche porte toujours sur les données actuelles et les archives ensemble.

## Sexe ratio
Au-dessus des résultats, une ligne de synthèse indique :
- le nombre de dossiers ;
- le nombre de garçons et de filles, avec les non renseignés à part ;
- le **sexe ratio M/F**, par exemple « 1,45 (145 garçons pour 100 filles) », ou « — » s'il n'y a aucune fille.

Le sexe ratio figure aussi dans les exports Excel et PDF.

## Sans régression
- Aucune donnée n'est modifiée.
- Les onglets Statistiques, Patients et Abréviations restent tels quels.
- La saisie reste lente à déclencher et rapide : attente d'une demi-seconde et rapprochements mémorisés.

## Détails techniques
- `src/routes/_authenticated/recherche.tsx` (CliniqueTab) : retirer les contrôles supprimés et garder `PeriodPicker`, les âges min et max, la tranche d'âge et le diagnostic avec sa datalist filtrée. Ajouter une carte « Sexe ratio » calculée par `useMemo` sur les lignes filtrées, et l'ajouter aux exports.
- Les filtres retirés sont forcés à leurs valeurs vides d'`EMPTY_FILTERS`, et `source` est fixé à « actuelles + archives ». `applyClinicalFilters` n'est pas modifié, ce qui garantit les mêmes totaux.
- Le diagnostic multicritère découpe la saisie en termes. Chaque terme passe par `matches()` du normalisateur existant, et tous doivent correspondre (logique ET).
