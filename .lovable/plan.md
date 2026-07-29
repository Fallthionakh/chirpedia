## Objectif
Permettre de modifier une intervention déjà enregistrée, via un bouton « Modifier » (crayon) placé à côté du bouton « Supprimer » dans la liste des interventions réalisées.

## Ce qui sera fait

### 1. Bouton Modifier dans la liste (`interventions/index.tsx`)
- Dans la colonne Actions de l'onglet « Interventions réalisées », ajouter une icône crayon avant la corbeille (masquée pour la secrétaire et pour les lignes supprimées).
- Ligne normale : ouvre le formulaire d'intervention en mode édition.
- Ligne Express (badge éclair) : ouvre le dialogue Express existant déjà utilisé dans l'onglet Programme, pré-rempli avec la programmation.

### 2. Mode édition du formulaire (`interventions/nouveau.tsx`)
- Accepter un paramètre `id` dans l'URL de la page.
- Si `id` présent : charger l'intervention existante (patient, date, diagnostics pré/post-op, type, chirurgien, aide opératoire, anesthésiste, type d'anesthésie, compte rendu, évolution, complications, observation post-op) et désactiver le pré-remplissage automatique VPA/consultation pour ne pas écraser les valeurs saisies.
- Le patient n'est pas modifiable en édition (affiché en lecture seule) afin de préserver la cohérence du dossier.
- Enregistrement : mise à jour de l'enregistrement existant au lieu d'une création ; les fichiers ajoutés sont rattachés à la même intervention.
- Titre, texte du bouton et message de confirmation adaptés (« Modifier l'intervention » / « Intervention mise à jour »), puis retour à la liste.

### 3. Cohérence
- Même bouton Modifier ajouté dans l'onglet Interventions du dossier patient, pour éviter deux comportements différents.

## Détails techniques
- Schéma de recherche de la route étendu avec `id: z.string().optional()`.
- Chargement via `supabase.from("interventions").select("*").eq("id", id)`, sauvegarde via `update(...).eq("id", id)`.
- Aucune modification de base de données requise ; les politiques d'accès existantes couvrent déjà la mise à jour.
