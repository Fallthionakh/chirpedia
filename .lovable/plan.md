## 1. Catégorie du motif — liste éditable

Actuellement, la liste « Catégorie du motif * » (page VPA, section Décision) est codée en dur (`MOTIFS` dans `src/routes/_authenticated/vpa/$id.tsx`). Objectif : permettre d'ajouter de nouvelles catégories qui sont persistées et réutilisables.

### Backend
- Nouvelle table `public.vpa_motif_categories` :
  - `value` (slug unique, ex. `aptitude_insuffisante`)
  - `label` (libellé affiché)
  - `created_by`, timestamps standards
- GRANTs + RLS :
  - Lecture : tout utilisateur authentifié
  - Insertion : tout utilisateur authentifié (les catégories sont partagées comme les pathologies)
  - Pas de suppression / modification depuis l'app (évite de casser les VPA historiques qui référencent une `value`)
- Seed initial avec les 4 valeurs actuelles (`aptitude`, `aptitude_avec_reserve`, `inaptitude_temporaire`, `inaptitude_definitive`).

### UI
Dans `src/routes/_authenticated/vpa/$id.tsx`, section décision :
- Remplacer le `<select>` statique par un petit composant : `<select>` chargé depuis la table + bouton « + Ajouter » qui ouvre un mini-dialog (Label + slug auto-généré) → insert → refetch → sélection automatique de la nouvelle valeur.
- Le composant React est local au fichier (pas de nouveau composant partagé), pour rester dans la portée de la demande.

## 2. Boutons « Retour » → page précédente

Aujourd'hui chaque page (consultations/$id, hospitalisations/$id, interventions/nouveau, patients/$id, vpa/$id, etc.) utilise `<Link to="/route-fixe">` pour son bouton retour, ce qui force toujours la même destination. Demande : revenir à la page précédente.

### Approche
- Remplacer ces `<Link to="...">` par un `<button onClick={() => router.history.back()}>` avec le même style et la même icône `ArrowLeft`.
- Fallback : si `window.history.length <= 1` (entrée directe par URL), naviguer vers la route parente actuelle (`/patients`, `/vpa`, etc.) pour éviter un retour hors application.
- Fichiers concernés :
  - `src/routes/_authenticated/vpa/$id.tsx`
  - `src/routes/_authenticated/consultations/$id.tsx`
  - `src/routes/_authenticated/consultations/nouveau.tsx`
  - `src/routes/_authenticated/hospitalisations/$id.tsx`
  - `src/routes/_authenticated/hospitalisations/nouveau.tsx`
  - `src/routes/_authenticated/interventions/nouveau.tsx`
  - `src/routes/_authenticated/patients/$id.tsx`
  - `src/routes/_authenticated/patients/$id.dossier.tsx`
  - `src/routes/_authenticated/patients/nouveau.tsx`

Les liens internes non-« retour » (ex. « Retour à la liste des interventions réalisées » qui pointe vers un onglet précis) ne sont pas touchés.

## Vérification

- Créer une nouvelle catégorie depuis la décision VPA → elle apparaît dans la liste, est sélectionnée, et reste disponible après refresh / pour une autre VPA.
- Depuis Patients → fiche patient → bouton retour : retourne à la page précédente (ex. dashboard) et non systématiquement à `/patients`.
- Accès direct par URL à `/vpa/$id` puis clic retour : fallback vers `/vpa`.
