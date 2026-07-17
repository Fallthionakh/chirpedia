## Objectif
Ajouter, dans les rapports **Consultations** et **Hospitalisations**, une vue agrégée **par groupe de pathologie**, en complément de la vue actuelle par pathologie/diagnostic.

## UX
Sur chaque page de rapport (`/rapports/consultations` et `/rapports/hospitalisations`), ajouter un sélecteur en haut :

- **Regroupement** : `Par pathologie` (défaut, comportement actuel) · `Par groupe de pathologie`

Le reste de l'interface (filtres de dates, tableau, cellules cliquables → `PatientsCellDialog`, export CSV) reste identique. Seule la colonne « Affection » change de contenu (nom de la pathologie vs nom du groupe) et les lignes sont regroupées en conséquence.

Lorsque le mode « Par groupe » est actif :
- Le libellé de la première colonne devient « Groupe de pathologie ».
- Les diagnostics dont le libellé ne correspond à aucune pathologie connue sont agrégés dans `(non groupé)`.
- Les pathologies existantes mais sans `groupe_id` sont agrégées dans `(sans groupe)`.
- Le nom du CSV exporté devient `rapport-consultations-par-groupe_<from>_<to>.csv` (idem hospitalisations).

## Résolution diagnostic → groupe
Les colonnes `consultations.diagnostic_principal` et `hospitalisations.diagnostic_entree` sont du texte libre. Pour rattacher un diagnostic à un groupe, on construit côté client un index :

1. Charger `pathologies(id, nom, groupe_id)` et `groupes_diagnostiques(id, nom)`.
2. Construire `Map<normalize(nom_pathologie), groupe_id | null>`.
3. Pour chaque ligne, `normalizeDiag(diagnostic)` → lookup dans la Map → `groupe_id` → nom du groupe (ou `(sans groupe)` / `(non groupé)`).

`normalizeDiag` est déjà exporté par `src/lib/rapports.ts`. On ajoute un utilitaire `resolveGroupeName(diag, pathoIndex, groupesById)` dans ce même fichier pour éviter de dupliquer la logique entre les deux rapports.

## Fichiers à modifier

- `src/lib/rapports.ts`
  - Ajouter `buildPathoGroupeIndex()` et `resolveGroupeName()` (helpers pour mapper un diagnostic texte vers un nom de groupe).

- `src/routes/_authenticated/rapports/consultations.tsx`
  - Ajouter l'état `groupBy: 'pathologie' | 'groupe'` (défaut `pathologie`).
  - Étendre `fetchRapport(from, to, groupBy)` : quand `groupBy === 'groupe'`, remplacer la clé d'agrégation `normalizeDiag(...)` par `resolveGroupeName(...)` en utilisant l'index chargé en parallèle des consultations.
  - Ajouter la clé `groupBy` à `queryKey` pour bien invalider le cache.
  - Adapter l'en-tête de colonne (« Affection / Consultation » → « Groupe de pathologie ») et le nom de fichier CSV selon le mode.

- `src/routes/_authenticated/rapports/hospitalisations.tsx`
  - Mêmes changements que ci-dessus, appliqués à la logique existante d'agrégation par `diagnostic_entree`.

## Hors périmètre
- Aucune modification de schéma : on garde les colonnes texte existantes.
- Pas de sous-total « groupe » dans la vue « Par pathologie » (mode unique à la fois via le sélecteur).
- Pas de changement des cellules cliquables ni de la structure des exports (colonnes identiques).