## Objectif
Filtrer la liste des hospitalisations pour n'afficher que les patients ayant un lit attribué, et renforcer la sélection du lit lors de la création.

## 1. Liste des hospitalisations (`src/routes/_authenticated/hospitalisations/index.tsx`)
- Ajouter un filtre côté requête `.not("lit", "is", null).neq("lit", "")` pour exclure les hospitalisations sans lit attribué.
- Ainsi seuls les patients réellement placés dans un lit apparaissent.

## 2. Création d'hospitalisation (`src/routes/_authenticated/hospitalisations/nouveau.tsx`)
- Rendre le champ **Lit attribué obligatoire** :
  - Dans `doSave`, si `f.lit` est vide → `toast.error("Veuillez choisir un lit avant d'enregistrer")` et stopper.
  - Désactiver le bouton Enregistrer tant que `f.lit` est vide.
- **Griser le champ Service** :
  - Toujours afficher le champ Service (au lieu de conditionnel sur `f.lit`).
  - Le rendre en lecture seule (`disabled`/`readOnly`) — se remplit automatiquement lorsqu'un lit est choisi via `onServiceChange` du `BedPicker`.
- **BedPicker : n'afficher que les lits libres** :
  - Le composant filtre déjà les lits occupés via la Map `occupied`. Vérifier que la logique exclut bien tous les lits actuellement occupés (elle le fait déjà : `beds.filter((b) => !occupied.has(...))`).
  - Retirer l'exception `|| b.label === value` en mode création (garder pour édition via `excludeHospitalisationId`) pour ne montrer que des lits strictement libres à la création.

## Détails techniques
- Le `BedPicker` accepte déjà `excludeHospitalisationId`. En création, on ne le passe pas, donc les lits occupés sont bien exclus.
- Le champ Service devient `<input disabled>` avec fond `bg-muted` pour indiquer le grisage.
- Message d'erreur clair si l'utilisateur tente de sauvegarder sans lit.
