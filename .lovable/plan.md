## Objectif

À chaque enregistrement d'un RDV avec sous-motif **« programmation »** depuis la consultation, créer une vraie ligne `programmation_interventions` (statut initial `programme`, `type_intervention` = « À définir ») pointant sur le même patient/date/heure. La liste du programme opératoire devient ainsi la source unique — plus de fusion à l'affichage.

## Changements

### 1. `RendezVousDialog` (`src/components/RendezVousDialog.tsx`)

Après l'insertion réussie dans `rendez_vous`, si `sousMotif === "programmation"` :

- Insérer dans `programmation_interventions` :
  - `patient_id` = même patient
  - `date_prevue` = `date_rdv`, `heure_prevue` = `heure_rdv`
  - `type_intervention` = `"À définir"` (placeholder éditable dans la liste)
  - `statut` = `"programme"`
  - `diagnostic` = `defaultMotif` si fourni (le diagnostic principal est déjà propagé depuis la consultation)
  - `commentaire` = « Créé automatiquement depuis la consultation »
  - `created_by` = user id
- Toast additionnel : « Ajouté au programme opératoire ».
- Échec silencieux (toast d'avertissement) sans bloquer la création du RDV.

Aucun autre appelant du dialog n'est affecté (les autres écrans passent `sousMotif` différent ou aucun).

### 2. Liste programme (`src/routes/_authenticated/interventions/index.tsx`)

Aucune fusion à ajouter : les lignes proviennent déjà de `programmation_interventions`. Les champs **Type d'intervention**, **Salle**, **Chirurgien** restent éditables via le dialog existant `ProgrammerDialog`.

Ajustement mineur : autoriser l'affichage/édition d'une ligne dont `type_intervention === "À définir"` — signalé visuellement par un badge « À définir » dans la colonne Type d'intervention (couleur atténuée).

### 3. Migration

Aucune migration nécessaire : `type_intervention` est déjà `text NOT NULL`, `date_prevue` est fournie, `statut='programme'` est valide.

## Non touchés

- Le flux consultation (`nouveau.tsx`) reste inchangé : c'est bien le dialog RDV qui déclenche l'insertion.
- Pas de nouveau statut d'enum ; on garde `programme` (l'absence de type précis se lit sur la valeur `"À définir"`).
- Les autres modules (VPA, dashboard) : inchangés.

## Fichiers touchés

- `src/components/RendezVousDialog.tsx` — insertion complémentaire quand `sousMotif="programmation"`.
- `src/routes/_authenticated/interventions/index.tsx` — badge « À définir » (léger).