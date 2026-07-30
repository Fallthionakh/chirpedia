## Objectif

Dans le tableau de bord, cliquer sur une pastille (Patients enregistrés, Consultations, Hospitalisations, Interventions) doit afficher **uniquement les patients comptés dans ce chiffre**, pour la période sélectionnée (Jour / Semaine / Mois / Année) — au lieu d'ouvrir la liste complète du module.

## Comportement attendu

- Clic sur une pastille → ouverture d'une fenêtre listant les enregistrements exacts qui composent le chiffre affiché.
- Titre de la fenêtre : intitulé de la pastille + période (ex. « Consultations — mois »), avec le compteur.
- Colonnes : Patient (lien cliquable vers le dossier), N° dossier, Date de l'enregistrement.
- Si le chiffre est 0, la pastille reste non cliquable (message « Aucun patient » sinon).
- Depuis la fenêtre, un lien « Voir la liste complète » conserve l'accès actuel au module correspondant.

## Détails techniques

- Fichier principal : `src/routes/_authenticated/dashboard.tsx`.
- Réutilisation du composant existant `src/components/PatientsCellDialog.tsx` (déjà utilisé pour le drill-down des rapports) ; ajout optionnel d'un lien « liste complète » en pied de dialogue.
- Les 4 requêtes de comptage actuelles (`count: exact, head: true`) restent inchangées. Au clic, une requête de détail est lancée avec **exactement les mêmes filtres** (`deleted_at is null` + `created_at >= début de période`) :
  - patients : `id, prenom, nom, numero_dossier, created_at`
  - consultations / hospitalisations / interventions : `created_at` + jointure `patient:patients(id, prenom, nom, numero_dossier)`
  - tri décroissant sur `created_at`, chargement à la demande (pas au montage) pour ne pas ralentir la page.
- Les cartes passent de `<Link>` à `<button>` avec le même style visuel (hover/bordure conservés).
