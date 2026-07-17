## Objectif

Lorsqu'on ajoute une nouvelle pathologie via le picker de diagnostics (principal / secondaire), obliger l'utilisateur à lui rattacher un **groupe de pathologie** (choix dans la liste existante) ou permettre la **création d'un nouveau groupe** à la volée.

## UX

Dans `DiagnosticsPicker` (utilisé pour Diagnostic principal et Diagnostic(s) secondaire(s)), quand l'utilisateur clique sur « Ajouter "xxx" » (nouveau nom absent de la liste), au lieu d'insérer directement la pathologie sans groupe, on ouvre une petite **modale de confirmation** :

- Titre : « Ajouter la pathologie "xxx" »
- Champ **Groupe** : une liste déroulante (`<select>`) alimentée par `groupes_diagnostiques`, avec :
  - option par défaut « — Choisir un groupe — »
  - toutes les entrées existantes triées par nom
  - option finale « ➕ Nouveau groupe… »
- Si l'utilisateur choisit « Nouveau groupe… », un champ texte apparaît sous le select pour saisir le nom du nouveau groupe.
- Boutons : « Annuler » / « Ajouter » (désactivé tant qu'un groupe (existant ou nouveau) n'est pas fourni).

À la validation :
1. Si nouveau groupe saisi → `insert` dans `groupes_diagnostiques`, on récupère l'`id`.
2. `insert` dans `pathologies` avec `nom` et `groupe_id`.
3. La pathologie est ajoutée à la sélection courante, le state local `pathos` et `groupes` du picker est mis à jour, la liste déroulante se ferme.
4. Toast « Pathologie ajoutée au groupe X ».

Le rattachement à un groupe devient **obligatoire** à la création (pour alimenter proprement les rapports groupés). Les pathologies existantes sans groupe ne sont pas impactées ; seules les nouvelles créations passent par cette modale.

## Fichier à modifier

- `src/components/DiagnosticsPicker.tsx`
  - Remplacer la fonction `addNew` par l'ouverture d'un `Dialog` local (composant `AddPathologieDialog` interne au fichier).
  - Le dialog gère : chargement/rafraîchissement des groupes, sélection ou création d'un groupe, insertion enchaînée (groupe puis pathologie), gestion d'erreur (nom déjà existant → récupération de l'existant, cas déjà couvert).
  - Après succès : `setPathos([...s, data])`, `setGroupes` (si nouveau groupe), `onChange([...value, data])`, fermeture du dialog et du dropdown.

## Hors périmètre

- Pas de changement sur `PathologieCombobox` (saisie texte libre, non concerné).
- Pas de modification du schéma SQL ni de nouvelle contrainte NOT NULL sur `pathologies.groupe_id` (les anciennes lignes restent tolérées).
- Pas de changement des rapports (déjà capables de rattacher via `resolvePathoGroupe`).
