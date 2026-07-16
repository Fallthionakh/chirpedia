## Objectif

Améliorer la liste des Visites pré-anesthésiques (VPA) pour mieux gérer les patients dont la décision est « À hospitaliser », suivre leur séjour, et permettre la reprogrammation de la VPA après leur sortie.

## Changements demandés

### 1. Étiquettes de décision réarrangées
Dans la table VPA, la colonne « Décision » affiche actuellement la valeur brute (ex. `validee`, `non_validee`, `hospitaliser`). Elle sera remplacée par un badge court et lisible :
- `validee` → « Apte »
- `non_validee` → « Inapte »
- `reportee` → « Reporté »
- `hospitaliser` → « À hospitaliser »
- rien → « — »

Le pastille « Statut » (colonne à côté) sera alignée sur les mêmes libellés pour éviter la redondance visuelle.

### 2. Statut « À hospitaliser » dans la liste
Ajout du statut `hospitaliser` dans le mapping `DISPLAY_STATUS` de `vpa/index.tsx` (indigo, libellé « À hospitaliser ») :
- Apparaît comme filtre-pastille en haut (compteur).
- Apparaît comme pastille dans la colonne Statut.
- Inclus dans les exports Excel/PDF.

### 3. Statut « Séjour » quand l'hospitalisation est effectuée
Quand une hospitalisation active est liée au patient (via `hospitalisations.vpa_request_id` ou fallback `patient_id` avec `date_sortie IS NULL`), la ligne VPA affiche à la place d'« À hospitaliser » un badge violet « Séjour ». Cliquer sur la ligne (ou sur l'icône dédiée) ouvre le dossier d'hospitalisation `/hospitalisations/$id` au lieu du détail VPA.

Implémentation : dans `reload()`, effectuer une seconde requête sur `hospitalisations` filtrée par `patient_id IN (...)` puis mapper `{ patient_id → { id, date_sortie } }` et enrichir chaque ligne avec `hospi_active` / `hospi_id`.

### 4. Retirer les patients exéatés + reprogrammer la VPA
Quand le patient est sorti (hospitalisation avec `date_sortie` non nulle et pas d'hospitalisation active ultérieure) ET que sa VPA est en statut `hospitaliser` :
- La ligne est masquée par défaut de la liste (filtre implicite).
- Une nouvelle section discrète « VPA à reprogrammer après séjour » apparaît sous l'agenda, listant ces patients avec un bouton « Reprogrammer VPA ». Ce bouton ouvre le `PickerDialog` (RDV) pré-rempli avec le patient et remet la VPA en statut `demande` / `en_attente` selon la fixation.

Implémentation : côté requête, garder la ligne mais marquer `post_sejour = true`. Filtrer dans `filtered` (`if (r.post_sejour) return false`). Rendre le bloc « À reprogrammer » à part.

## Détails techniques

- Fichier principal : `src/routes/_authenticated/vpa/index.tsx`
  - Étendre `VpaRow` avec `hospi_id?: string | null`, `hospi_active?: boolean`, `post_sejour?: boolean`.
  - Ajouter `DISPLAY_STATUS.hospitaliser` et `DISPLAY_STATUS.sejour`.
  - Adapter `computeDisplayStatus` pour renvoyer `sejour` si hospi active, `hospitaliser` si décision = `hospitaliser` sans hospi.
  - Adapter `onRowClick` : si `sejour` → `navigate({ to: "/hospitalisations/$id", params: { id: hospi_id } })`.
  - Rendre les décisions en texte court via une map `DECISION_LABELS`.
  - Ajouter la section « À reprogrammer après séjour » avec bouton ouvrant `setRdvFor(r)` (déjà existant).
- Fichier secondaire : `src/routes/_authenticated/vpa/-components.tsx` — synchroniser les libellés `hospitaliser` / `sejour` si utilisés ailleurs.
- Pas de migration SQL : on lit uniquement `hospitalisations` existant. Aucune colonne ajoutée.

## Hors périmètre
- Aucun changement dans le module Hospitalisations.
- Aucun changement dans les rôles ou permissions.
- Aucune modification des exports au-delà du nouveau libellé.
