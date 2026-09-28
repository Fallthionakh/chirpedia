# Référentiel des pathologies et cohérence de la Recherche statistique

## 1. Audit (lecture seule, aucune donnée modifiée)
- Extraire tous les diagnostics distincts (consultations actuelles, hospitalisations, interventions, archives) avec leur nombre de patients.
- Cas HO / hernie ombilicale : lister les dossiers présents dans une recherche et absents de l'autre, avec la cause (variante non reconnue, faute, doublon de patient, diagnostic multiple, filtre, méthode de comptage).
- Produire un rapport Excel des anomalies dans vos documents.

## 2. Référentiel réutilisable
- Table des pathologies de référence : identifiant unique, libellé de référence, groupe.
- Table des variantes : abréviation, synonyme ou orthographe, statut (validée / proposée / rejetée).
- Historique de chaque modification (qui, quand, avant / après).
- Les abréviations actuelles sont reprises comme variantes validées ; le diagnostic saisi à l'origine n'est jamais modifié.

## 3. Moteur de rapprochement unique
- Normalisation : majuscules, accents, espaces.
- Abréviation courte : correspondance au mot entier ou à une variante enregistrée uniquement.
- Fautes et termes proches : proposés comme suggestions, jamais fusionnés automatiquement.
- Latéralité ignorée ; localisations, formes et complications différentes restent distinctes.
- Un seul module utilisé par la liste, les totaux, les tableaux, les graphiques et les exports, avec les mêmes filtres.
- Affichage séparé : patients distincts et nombre de consultations / dossiers.

## 4. Administration
- Page « Référentiel des pathologies » : pathologies et variantes, termes non reconnus (avec effectifs), rapprochements proposés à valider ou rejeter, historique.

## 5. Contrôle final
- Vérifier que « HO », « ho » et « hernie ombilicale » renvoient exactement les mêmes patients, puis faire le même test sur une dizaine d'autres pathologies réelles.
- Rapport : anomalies détectées, règles corrigées, cas restant à valider.

## Détails techniques
- Migration : `pathologie_reference`, `pathologie_variantes`, `pathologie_referentiel_historique` (GRANT + RLS : lecture pour les utilisateurs connectés, écriture pour les administrateurs), trigger d'historique.
- Reprise en données des entrées de `diagnostic_synonymes` et `pathologies`.
- Remplacement du rapprochement tolérant dans `src/lib/stats.ts` par un résolveur unique (résolution en cache) partagé par `recherche.tsx` et `stats-export.ts`.

## Coût
Chantier important (environ 10 à 20 interventions). Il peut être fait par étapes : l'étape 1 seule donne déjà l'explication de l'écart HO.
