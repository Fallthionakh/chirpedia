## Objectif
Enrichir la page **Nouvelle intervention** (`src/routes/_authenticated/interventions/nouveau.tsx`) avec le contexte VPA et permettre l'ajout de pièces jointes.

## Modifications

### 1. Pré-remplissage depuis la VPA validée
Dans le `useEffect` qui charge la dernière VPA validée du patient, étendre la sélection à `numero_vpa, date_realisation_vpa, anesthesiste_nom, type_anesthesie` et pré-remplir :
- `type_anesthesie` ← `vpa.type_anesthesie` (modifiable)
- `anesthesiste` ← `vpa.anesthesiste_nom` (déjà fait, conservé, modifiable)

Stocker aussi `numero_vpa`, `date_realisation_vpa`, `vpa_id` dans un state local `vpaInfo` pour l'affichage.

### 2. Bandeau "Contexte VPA"
Sous la sélection patient, afficher une carte compacte quand `vpaInfo` existe :
- **N° VPA** (cliquable, en `text-primary underline`) → `Link to="/vpa/$id" params={{ id: vpaInfo.id }} search={{ from: "intervention-nouveau", patientId }}`
- **Date VPA** formatée
- **Anesthésiste VPA**

### 3. Bouton "Retour à Nouvelle intervention" dans la fiche VPA
Dans `src/routes/_authenticated/vpa/$id.tsx` :
- Ajouter validation search `{ from?: string, patientId?: string }`
- Si `search.from === "intervention-nouveau"`, afficher en haut un bouton `Retour à la nouvelle intervention` → `navigate({ to: "/interventions/nouveau", search: { patient_id: search.patientId } })`

### 4. Pièces jointes (documents, photos)
Sous le champ « Compte rendu opératoire », ajouter une zone d'upload :
- Utilise le bucket Storage existant `intervention-files` (déjà utilisé ailleurs — à vérifier ; sinon créer via `supabase--storage_create_bucket` privé).
- Composant local `InterventionFilesUploader` :
  - À la création : buffer local (`File[]`) tant que l'intervention n'est pas enregistrée.
  - Après `insert` de l'intervention (obtention de `inserted.id`), boucler : upload dans `intervention-files/{patient_id}/{intervention_id}/{uuid}-{filename}` puis `insert` dans `public.intervention_files`.
  - Aperçu des images (miniature) et lien pour les PDF/autres.
  - Bouton retirer avant enregistrement.

### 5. Détails techniques
- Types : étendre la requête VPA (déjà via `as any`) pour inclure les nouveaux champs.
- Aucune migration nécessaire (colonnes et table `intervention_files` existent).
- Vérifier l'existence du bucket ; à défaut créer bucket privé `intervention-files` avec policies RLS (owner-only via `auth.uid()`).
- `BackButton` déjà utilisé pour retour standard ; le bouton dédié VPA→Intervention est distinct (préserve les données saisies via `search.patient_id`).

## Limite connue
Les fichiers sélectionnés avant enregistrement restent en mémoire ; si l'utilisateur quitte la page sans sauvegarder, ils sont perdus (comportement attendu).
