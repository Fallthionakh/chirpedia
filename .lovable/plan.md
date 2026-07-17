
## Objectif
Ajouter au dossier patient un nouvel onglet **Documents** permettant de téléverser des PDF et photos, avec typologie (laboratoire, imagerie, ECG, EEG, EMG, échographie, radiographie, document simple, image, autres) et classement automatique par rubrique.

## Backend

### 1. Bucket de stockage
- Créer un bucket privé `patient-documents` (via `supabase--storage_create_bucket`).
- Politiques RLS sur `storage.objects` : SELECT/INSERT/UPDATE/DELETE réservés aux utilisateurs `authenticated` (soft-delete via table).

### 2. Table `patient_documents`
Colonnes :
- `id uuid pk default gen_random_uuid()`
- `patient_id uuid references patients on delete cascade`
- `type text not null` — valeur libre (laboratoire, imagerie, ECG, EEG, EMG, échographie, radiographie, document simple, image, autres, ou type ajouté par l'utilisateur)
- `categorie text not null` — dérivée du type : `imagerie` (imagerie/écho/radio/ECG/EEG/EMG), `laboratoire`, `document`, `image`
- `titre text` (nom lisible), `description text`
- `storage_path text not null`, `mime_type text`, `taille bigint`
- `created_by uuid`, `created_at timestamptz default now()`
- `deleted_at timestamptz`, `deleted_by uuid`, `motif_suppression text` (soft delete cohérent avec le reste de l'app)

GRANT + RLS classiques (`authenticated` full CRUD, `service_role` all).

### 3. Table `patient_document_types` (types dynamiques)
Réutilisable pour l'ajout à la volée depuis l'UI (comme motifs VPA / interventions).
- `id`, `libelle unique`, `categorie` (imagerie/laboratoire/document/image), `created_at`.
- Seed avec les valeurs de base (Laboratoire, Imagerie, ECG, EEG, EMG, Échographie, Radiographie, Document simple, Image, Autres).

## Frontend

### 1. Onglet Documents
Dans `src/routes/_authenticated/patients/$id.tsx` :
- Ajouter `["documents", \`Documents (${counts.d})\`]` dans la barre d'onglets (entre Examens et Prescriptions).
- Ajouter le compteur `d` dans `counts` (query sur `patient_documents` non supprimés).
- Rendu `<DocumentsTab patientId={id} />`.

### 2. Composant `DocumentsTab` (nouveau fichier `src/components/patient/DocumentsTab.tsx`)
- **Header** : bouton « Ajouter un document » ouvrant un dialog.
- **Dialog d'ajout** :
  - Sélecteur **Type** (combobox avec ajout dynamique — même pattern que `MotifCategorieSelect`).
  - Champ fichier (`accept="application/pdf,image/*"`), aperçu miniature si image.
  - Champ titre optionnel + description.
  - Bouton « Ajouter » : upload dans le bucket sous `patients/{patient_id}/{uuid}-{filename}`, puis insert dans `patient_documents` avec `categorie` calculée côté client à partir du type.
- **Affichage groupé** : quatre sections repliables triées :
  1. **Imagerie** (imagerie, écho, radio, ECG, EEG, EMG)
  2. **Laboratoire**
  3. **Documents**
  4. **Images**
  Chaque carte affiche icône (PDF ou vignette image via signed URL), titre, type, date, taille. Actions : Ouvrir (signed URL nouvelle onglet), Télécharger, Supprimer (soft delete via `useSoftDelete`).

### 3. Mapping type → catégorie
Fonction utilitaire :
```
imagerie: Imagerie, Échographie, Radiographie, ECG, EEG, EMG
laboratoire: Laboratoire
image: Image
document: Document simple, Autres, + tout type custom sans catégorie explicite
```
Pour les types custom, la catégorie est choisie dans le formulaire d'ajout de type.

## Fichiers touchés
- `supabase/migrations/*_patient_documents.sql` (bucket policies + tables + grants + seed types)
- `src/components/patient/DocumentsTab.tsx` (nouveau)
- `src/components/patient/DocumentTypeSelect.tsx` (nouveau, combobox + ajout)
- `src/routes/_authenticated/patients/$id.tsx` (ajout onglet + compteur)

## Notes
- Utilisation du hook existant `useSoftDelete` pour la corbeille.
- Aucune modification du reste du dossier patient.
