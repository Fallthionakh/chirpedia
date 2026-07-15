## Objectif
Ajouter la suppression logique (soft delete) avec motif dans les listes : Consultations, Hospitalisations, Interventions réalisées, Programme opératoire, Visites pré-anesthésiques. Les éléments supprimés restent visibles avec une mention « Supprimé », filtrables, et chaque suppression est tracée dans le journal d'audit.

## 1. Base de données (migration SQL)

`consultations` et `hospitalisations` ont déjà `deleted_at / deletion_reason / deleted_by`. Ajouter les mêmes colonnes à :
- `interventions`
- `programmation_interventions`
- `vpa_requests`

Créer un trigger `on_soft_delete_audit` (AFTER UPDATE) sur ces 5 tables : quand `deleted_at` passe de NULL à une valeur, insérer dans `audit_log` :
- `action = 'soft_delete'`
- `table_name` = nom de la table
- `row_id` = id de la ligne
- `user_id` = `auth.uid()` (fallback sur `deleted_by`)
- `details` = `{ reason, patient_id, previous_status }`

Ajuster les index uniques partiels (VPA/consultation/hospitalisation/intervention actifs) pour exclure `deleted_at IS NOT NULL`, afin qu'une entrée supprimée ne bloque plus la recréation.

## 2. Composant partagé (déjà existant)

`DeleteReasonDialog` / `useSoftDelete` gèrent déjà le flux (motif obligatoire, `deleted_at/deletion_reason/deleted_by`). Réutilisation directe dans les 5 listes.

## 3. Modifications d'interface — pattern identique par liste

Pour chacune des pages :
- `src/routes/_authenticated/consultations/index.tsx`
- `src/routes/_authenticated/hospitalisations/index.tsx`
- `src/routes/_authenticated/interventions/index.tsx`
- `src/routes/_authenticated/programme-operatoire/index.tsx`
- `src/routes/_authenticated/vpa/index.tsx`

### Requête
Ne plus filtrer côté serveur sur `deleted_at is null` : récupérer tous les éléments (incluant supprimés), pour permettre l'affichage historique.

### Filtre « Statut de suppression »
Ajouter un select à côté des filtres existants :
- **Actifs** (défaut) — masque les supprimés
- **Supprimés uniquement**
- **Tous**

### Rendu ligne supprimée
- Ligne grisée (`opacity-60`), texte barré sur les colonnes principales.
- Badge rouge « Supprimé » avec tooltip : motif + auteur + date/heure.
- Actions désactivées (voir/imprimer/modifier/clôturer) — cohérent avec la règle déjà décrite dans `DeleteReasonDialog`.

### Bouton Supprimer
- Icône corbeille rouge sur chaque ligne active (masquée pour rôle secrétaire).
- Ouvre `DeleteReasonDialog` avec la bonne table et l'id.
- Après suppression : mise à jour locale + invalidation du cache.

### Suppression en masse (Consultations et Hospitalisations où la sélection existe déjà)
Ajouter dans la barre d'actions groupées un bouton « Supprimer la sélection » qui ouvre un dialogue unique demandant le motif, puis applique le soft delete en masse (une requête `.update().in('id', ids)`), et déclenche l'audit via le trigger DB (une entrée par ligne).

## 4. Journal d'audit

La page `/admin/audit` existe déjà et affiche `audit_log`. Aucun changement nécessaire — le trigger SQL alimente automatiquement le journal avec : utilisateur, action `soft_delete`, module (table), référence (id), détails (motif). Le filtre « Module » permet déjà de filtrer par table.

## 5. Points techniques

- Aucune modification du composant `DeleteReasonDialog` — il fait déjà tout le nécessaire.
- Les RLS existantes autorisent déjà l'`UPDATE` des colonnes de suppression par les rôles cliniques.
- Le trigger est en `SECURITY DEFINER` avec `search_path = public` pour écrire dans `audit_log` sans dépendre des permissions de la ligne.
- Les index uniques (une seule consultation active, VPA active, etc.) sont recréés avec la clause `WHERE deleted_at IS NULL` pour ne pas bloquer.
- Rôle secrétaire : bouton supprimer masqué via `useIsSecretaire` (aligné sur les autres actions cliniques).

## 6. Livrable

- 1 migration SQL (colonnes + trigger d'audit + réindexation).
- 5 pages listes modifiées (filtre supprimés + bouton + rendu ligne supprimée).
- 2 pages listes avec suppression en masse (consultations, hospitalisations).