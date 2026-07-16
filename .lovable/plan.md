## Objectif

Transformer le champ **Intervention prévue \*** en sélecteur **multi-choix** avec possibilité d'**ajouter à la volée** une intervention inexistante (persistée dans `types_interventions`, comme aujourd'hui). Appliquer ce comportement partout où le champ apparaît lors d'une **nouvelle VPA**.

## Emplacements ciblés

1. **`src/components/PrescriptionDialog.tsx`** — Nouvelle VPA depuis le dossier patient (le champ actuel avec « * »).
2. **`src/routes/_authenticated/vpa/index.tsx`** — Dialogue « Créer un rendez-vous VPA » → onglet **Nouveau patient (sans demande)** (champ actuellement en saisie libre simple).

## Comportement

- Champ de recherche + liste déroulante des `types_interventions` déjà connus.
- Clic sur un item = ajout en **chip** au-dessus du champ.
- Chips retirables via une croix.
- Si la saisie ne correspond à aucun item existant → bouton **« + Ajouter "xxx" »** qui :
  - insère la nouvelle valeur dans la table `types_interventions` ;
  - l'ajoute automatiquement aux chips sélectionnés ;
  - la rend disponible pour les prochaines demandes.
- Champ requis : au moins **une** intervention sélectionnée pour soumettre.

## Persistance

- La colonne `vpa_requests.intervention_prevue` (TEXT) reste inchangée.
- Les interventions sélectionnées sont stockées **jointes par « ; »** (`Cholécystectomie; Hernie inguinale`).
- Format déjà consommé côté `interventions/nouveau.tsx` qui splitte sur `\s*;\s*` — aucune régression.
- Affichage lecture seule (VPA détail, liste VPA, dossier patient, PDF) : la chaîne s'affiche telle quelle, séparateur `;` naturellement lisible.

## Composant

Nouveau composant partagé **`src/components/InterventionsMultiSelect.tsx`** :
- props `{ value: string[]; onChange: (v: string[]) => void }` ;
- charge `types_interventions`, gère recherche/ajout, expose une API simple ;
- utilisé dans les deux emplacements ci-dessus pour rester DRY.

Helpers :
- `parseInterventions(text: string | null): string[]` (split `;`).
- `serializeInterventions(list: string[]): string` (join `; `).

## Non concerné

- **Programme opératoire** (`type_intervention`) : déjà multi-choix selon l'historique — non modifié.
- **Intervention réalisée** (`interventions/nouveau.tsx`, `type_intervention`) : reste mono-valeur (acte réellement effectué), simplement pré-rempli avec la 1ʳᵉ intervention prévue de la VPA (déjà en place).
- Aucune migration SQL nécessaire.

## Détails techniques

- Réutiliser le pattern existant dans `PrescriptionDialog.tsx` (fetch `types_interventions`, insertion, tri) mais en mode multi.
- Chips : style `bg-primary/10 text-primary` cohérent avec `DiagnosticsPicker`.
- Validation : bloquer soumission si `value.length === 0` avec toast « Sélectionnez au moins une intervention prévue ».
