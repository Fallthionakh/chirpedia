# Simplification des statuts VPA

Objectif : dans le module Visites pré-anesthésiques, afficher une liste unique avec seulement 5 statuts visibles.

## Mapping des statuts

| Statut affiché | Correspondance interne (`vpa_requests.statut`) |
|---|---|
| **En attente** | `rdv_non_fixe`, `rdv_fixe`, `vpa_en_cours` |
| **Apte** | `validee` |
| **Inapte** | `non_validee` |
| **Reporté** | `reportee` |
| **Annulé** | `annulee` |

La logique métier (RDV, décision, historique, triggers SQL `vpa_compute_statut`) reste inchangée : seule la couche présentation est simplifiée.

## Changements

### `src/routes/_authenticated/vpa/index.tsx`
- Remplacer les onglets/filtres de statut par les 5 nouveaux libellés.
- Ajouter un helper `displayStatut(statut)` qui replie les 3 états d'attente en `en_attente`.
- Adapter les badges de la liste (couleurs + labels) : En attente (gris/ambre), Apte (vert), Inapte (rouge), Reporté (orange), Annulé (neutre).
- Adapter les compteurs / cartes de stats en tête sur les 5 statuts.
- Adapter le filtre d'export sur la même base.

### `src/routes/_authenticated/vpa/-components.tsx` (si des badges y sont définis)
- Aligner le composant `StatutBadge` (ou équivalent) sur les 5 libellés.

### `src/routes/_authenticated/vpa/$id.tsx`
- Afficher le statut résumé (5 valeurs) en tête du dossier, tout en conservant les actions détaillées (fixer RDV, marquer réalisée, décision) qui pilotent le statut interne.

## Hors périmètre
- Pas de migration SQL : les valeurs internes et les triggers sont conservés.
- Aucun changement dans `PrescriptionDialog` (la création de demande reste identique).
- Le flux de fixation de rendez-vous et de saisie de décision par l'anesthésiste est préservé, seule l'étiquette affichée change.
