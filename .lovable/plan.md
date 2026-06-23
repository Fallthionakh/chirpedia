## Objectif

Transformer le bouton « Traitement » de la fiche hospitalisation en un dialogue à 2 onglets permettant à la fois la prescription médicale et le suivi d'exécution par l'infirmier.

## Modifications

### 1. Nouveau composant `TraitementHospitalisationDialog.tsx`

Wrapper avec onglets shadcn `Tabs` :

- **Onglet « Prescrire »** : intègre le contenu existant de `TraitementDialog` (formulaire de prescription médicament/acte avec planification).
- **Onglet « Exécuter »** : intègre le composant existant `SurveillanceTraitements` (déjà opérationnel : liste des exécutions avec statut Fait / À faire / En retard, dépassement formaté en mn/h/j, popup pour marquer effectué avec date, heure, observation).

Props : `open`, `onClose`, `patientId`, `patientLabel`, `hospitalisationId`, `onSaved`.

L'onglet « Exécuter » est l'onglet par défaut à l'ouverture (cas d'usage principal infirmier).

### 2. `src/routes/_authenticated/hospitalisations/$id.tsx`

- Remplacer l'import `TraitementDialog` par `TraitementHospitalisationDialog`.
- Remplacer le rendu `<TraitementDialog .../>` (ligne ~202) par `<TraitementHospitalisationDialog .../>` avec les mêmes props.
- Le bouton « Traitement » (ligne ~109) conserve son `onClick={() => setTrtOpen(true)}`.

### 3. Légers ajustements `SurveillanceTraitements.tsx`

- Aujourd'hui le composant est rendu dans `SurveillanceDialog` (popup d'ajout d'une surveillance). Il reste réutilisable tel quel : aucune modification de logique nécessaire.
- Vérifier que la popup d'édition d'exécution (déjà présente via `editing`) fonctionne correctement quand le composant est rendu dans un Dialog parent (z-index, focus trap) — sinon ajuster.

## Détails techniques

- `Tabs` / `TabsList` / `TabsTrigger` / `TabsContent` depuis `@/components/ui/tabs`.
- Le `DialogContent` passe en `max-w-3xl` pour accueillir la liste d'exécutions.
- Pour éviter la duplication de code, le formulaire de prescription actuel de `TraitementDialog` est extrait en sous-composant `TraitementForm` exporté et réutilisé dans l'onglet « Prescrire ». `TraitementDialog` reste utilisable ailleurs (consultations) sans changement d'API.
- Après une prescription (`onSaved`), basculer automatiquement vers l'onglet « Exécuter » et recharger la liste.

## Hors-scope

- Aucune modification de schéma base de données (les tables `traitements` et `traitement_executions` existent déjà).
- Aucune modification du composant `TraitementDialog` utilisé depuis les consultations.
- Aucune modification de la logique de calcul de statut (déjà implémentée).