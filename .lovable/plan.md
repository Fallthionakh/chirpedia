## Objectifs

1. Élargir la détection de doublons dans **Nouveau patient** : en plus du numéro de dossier, déclencher aussi sur **Nom + Prénom** et sur **Téléphone urgence**.
2. Quand la structure de référence est **Poste de santé / Centre de santé / Hôpital**, ouvrir des champs supplémentaires (nom, adresse, téléphone de la structure).
3. Dans **Nouvelle consultation**, si le patient n'existe pas dans la liste, permettre de le créer sur place (même formulaire que Nouveau patient) sans quitter le flux.

## Détail des changements

### 1. Détection de doublons étendue (`src/routes/_authenticated/patients/nouveau.tsx`)

- L'effet actuel sur `ancien_numero_dossier` recherche déjà `numero_dossier` / `ancien_numero_dossier`. On garde.
- Nouvel effet **Nom + Prénom** : dès que `prenom` et `nom` ont ≥ 2 caractères chacun, lookup `patients` filtrant `prenom.ilike` ET `nom.ilike`, avec debounce 300 ms → nouvel état `nameMatches` affiché dans une bannière identique aux autres (mêmes actions : Dossier / Consultation / Hospitalisation / Intervention).
- L'effet **Téléphone parent** existant est étendu pour interroger aussi le téléphone urgence (`telephone_parent.ilike OR telephone_urgence.ilike`) — déjà partiellement le cas ; on ajoute un effet symétrique déclenché par `telephone_urgence` qui alimente `phoneMatches` (même liste, dédupliquée par id).
- Les bannières sont toutes non bloquantes : l'utilisateur peut ignorer et continuer la création.

### 2. Structure de référence — champs conditionnels

Dans le formulaire `Informations administratives` :

- Quand `structure_reference ∈ { poste_sante, centre_sante, hopital }`, afficher un sous-bloc avec trois champs texte : **Nom de la structure**, **Adresse de la structure**, **Téléphone de la structure**.
- Ces trois champs sont stockés en base sur la table `patients` via une migration :
  - `structure_nom text`
  - `structure_adresse text`
  - `structure_telephone text`
- Enregistrement inclus dans le payload d'insertion. Champs vidés/mis à null si la structure repasse à `lui_meme` ou vide.

### 3. Création patient depuis la consultation

Dans `src/routes/_authenticated/consultations/nouveau.tsx` (au niveau du `PatientPicker`) :

- Ajouter un bouton **« + Nouveau patient »** à côté du `PatientPicker`.
- Ouvrir un `Dialog` plein écran (large) qui monte un composant partagé `PatientForm` extrait de `patients/nouveau.tsx` (mêmes champs, même détection de doublons, même logique âge/tranche/structure).
- Refactor léger : sortir le corps du formulaire (états + JSX du formulaire administratif + sous-blocs âge & structure) dans `src/components/PatientForm.tsx`, exposant `onCreated(patient)` et `onCancel()`.
  - `patients/nouveau.tsx` réutilise `PatientForm` avec `onCreated` → passe à l'écran de confirmation actuel.
  - Dans la consultation, `onCreated(patient)` sélectionne automatiquement le patient créé (`setPatient(...)`) et ferme le dialog.
- Aucun changement dans le reste du flux consultation.

### 4. Migration BDD

```sql
ALTER TABLE public.patients
  ADD COLUMN IF NOT EXISTS structure_nom text,
  ADD COLUMN IF NOT EXISTS structure_adresse text,
  ADD COLUMN IF NOT EXISTS structure_telephone text;
```
(Pas de changement RLS ni GRANT : table existante.)

## Fichiers touchés

- `supabase/migrations/*` — ajout colonnes structure.
- `src/components/PatientForm.tsx` — **nouveau** (extraction).
- `src/routes/_authenticated/patients/nouveau.tsx` — utilise `PatientForm` ; conserve l'écran de confirmation.
- `src/routes/_authenticated/consultations/nouveau.tsx` — bouton « + Nouveau patient » + `Dialog` avec `PatientForm`.

## Hors périmètre

- Pas de fusion automatique des doublons détectés.
- Pas de modification des autres modules (hospitalisation, VPA, intervention).
