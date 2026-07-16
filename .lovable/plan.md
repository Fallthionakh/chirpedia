## Objectif

Rendre plus lisible la colonne « Décision » de la liste VPA et gérer proprement le cycle hospitalisation → sortie → reprogrammation.

## Changements

### 1. Colonne « Décision » — libellés courts et colorés
Remplacer l'affichage brut (`validee`, `non_validee`, `hospitaliser`…) par un badge coloré compact :
- `validee` → « Apte » (vert)
- `non_validee` → « Inapte » (rose)
- `reportee` → « Reporté » (jaune)
- `hospitaliser` → « À hospitaliser » (**rouge**) tant qu'aucune hospitalisation active n'est liée
- `hospitaliser` + hospitalisation active liée → « Hospitalisé » (**vert**), cliquable → ouvre `/hospitalisations/$id`
- rien → « — »

La colonne « Statut » à côté reste inchangée (déjà des pastilles).

### 2. Lien VPA ↔ hospitalisation
Dans `reload()`, après avoir chargé les demandes VPA, faire une requête `hospitalisations` sur les `patient_id` concernés (colonnes `id, patient_id, date_sortie`), garder la plus récente par patient. Enrichir chaque ligne :
- `hospi_id` : id de l'hospitalisation la plus récente
- `hospi_active` : true si `date_sortie` est null

Le badge vert « Hospitalisé » n'est actif que si `decision = 'hospitaliser'` ET `hospi_active`.

### 3. Retrait après exéat + reprogrammation
Quand la VPA est en `decision = 'hospitaliser'` et que l'hospitalisation liée a `date_sortie` non nulle (patient exéaté) :
- La ligne est retirée de la liste principale (filtrée dans `filtered`).
- Une nouvelle section discrète « VPA à reprogrammer après séjour » apparaît juste sous l'agenda, listant ces patients avec un bouton « Reprogrammer VPA ». Ce bouton ouvre le `RdvDialog` existant, et lors de la sauvegarde la décision est réinitialisée (`decision = null`, `motif = null`) pour que la ligne revienne dans le flux normal en statut « En attente ».

## Détails techniques

Fichier unique : `src/routes/_authenticated/vpa/index.tsx`
- Étendre le type `VpaRow` avec `hospi_id`, `hospi_active`, `hospi_sortie` (optionnels, hydratés côté client).
- Ajouter une map `DECISION_BADGE` (label + classes tailwind) et un composant `DecisionCell`.
- Adapter `reload()` pour requêter `hospitalisations` en second et fusionner en mémoire.
- Filtrer la liste : masquer les lignes `decision === 'hospitaliser' && hospi_id && !hospi_active` (patient exéaté).
- Ajouter le bloc « À reprogrammer après séjour » sous `<VpaAgendaBlock>`.
- Étendre `RdvDialog` avec un prop optionnel `resetDecision` : si vrai, l'update inclut `decision: null, motif: null, motif_categorie: null, nouvelle_date_proposee: null, statut: 'rdv_fixe'`.

Aucune migration SQL nécessaire (on lit `hospitalisations` existant, on écrit sur des colonnes existantes).

## Hors périmètre
- Module Hospitalisations inchangé.
- Colonne « Statut », exports, permissions inchangés.
