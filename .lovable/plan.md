# Rapport interventions — libellé des pathologies chirurgicales

## Problème constaté

Sur la période du 01/08 au 13/08/2026, le tableau n'affiche qu'une seule ligne « EXPRESS » avec 9 interventions. En effet, les interventions saisies en mode Express enregistrent le type d'intervention avec la valeur littérale « Express » (ou « À définir »), alors que l'acte réel est renseigné dans le champ Indication (ex. APPENDICECTOMIE, Cure, génitoplastie).

## Correction

La colonne PATHOLOGIES CHIRURGICALES est construite à partir du type d'intervention. Lorsque ce type est un simple marqueur technique (« Express », « À définir », vide), le rapport prend l'indication à la place ; en dernier recours seulement, le diagnostic ; sinon « (non précisé) ».

Le périmètre reste inchangé : interventions enregistrées + programmations au statut « réalisé » non rattachées à une intervention.

## Comportement attendu

- Chaque acte opératoire est compté sous son libellé réel (ex. APPENDICECTOMIE : 2, CURE : 3…), plus de ligne fourre-tout « EXPRESS ».
- Le découpage des types multiples (séparés par « , », « ; », « / », « + ») et la normalisation (majuscules, suppression de la latéralité droite/gauche) restent appliqués, y compris aux libellés issus de l'indication.
- Pastilles récapitulatives, drill-down patients et exports Excel/CSV/PDF utilisent automatiquement ces nouveaux libellés.

## Détails techniques

Fichier concerné : `src/routes/_authenticated/rapports/interventions.tsx`

- Ajouter `indication` et `diagnostic` à la requête `programmation_interventions` (déjà des colonnes existantes), et `diagnostic_preop`/`diagnostic_postop` comme repli pour la table `interventions`.
- Introduire une fonction locale `libelleActe(row)` : renvoie `type_intervention` s'il n'est pas dans la liste des marqueurs (`express`, `à définir`, `a definir`, vide) ; sinon `indication` ; sinon le diagnostic ; sinon `(non précisé)`.
- Cette valeur alimente le découpage existant en types multiples puis `normalizeDiag`.
- Aucune modification de base de données, aucun changement d'export ni de permissions.
