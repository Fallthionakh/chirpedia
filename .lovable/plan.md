## Objectif

Fusionner tous les patients en doublon partageant le même **ancien numéro de dossier**. La fiche **la plus récente** (created_at max) devient la fiche maître ; toutes les fiches plus anciennes lui sont fusionnées puis archivées (soft-delete). Toutes les références dans les autres modules sont réaffectées au maître.

## Doublons détectés (8 groupes, 22 fiches à fusionner)

| Ancien n° | Fiches |
|---|---|
| 476/26 | 7 |
| 311/06 | 5 |
| 9579/26 | 4 |
| 743/26 | 4 |
| 927/26 | 3 |
| 988/26 | 3 |
| 358/26 | 2 |
| 322/06/26 | 2 |

## Tables réaffectées (patient_id → maître)

`consultations`, `hospitalisations`, `interventions`, `programmation_interventions`, `operative_reports`, `vpa_requests`, `rendez_vous`, `prescriptions`, `specialty_prescriptions`, `traitements`, `examens`, `exam_files`, `intervention_files`.

Les tables enfants (`consultation_diagnostics`, `traitement_executions`, `hospital_surveillance`, `vpa_exam_items`, `vpa_history`, `actes_infirmiers`) suivent automatiquement leur parent — pas de réaffectation nécessaire.

## Logique de fusion (par groupe d'ancien numéro)

1. **Maître** = patient avec `created_at` max parmi le groupe.
2. **Complétion** : pour chaque champ démographique/ATCD du maître qui est NULL ou vide, copier la valeur non-vide la plus récente trouvée parmi les doublons (`prenom`, `nom`, `sexe`, `date_naissance`, `adresse`, `telephone_parent`, `personne_a_contacter`, `telephone_urgence`, `couverture_medicale`, `structure_reference`, `atcd_*`, `devenir`, `devenir_date`, `devenir_commentaire`, `tranche_age`).
3. **Réaffectation** : `UPDATE ... SET patient_id = master_id WHERE patient_id IN (duplicates)` sur les 13 tables listées.
4. **Archivage des doublons** : soft-delete (`deleted_at = now()`, `deletion_reason = 'Fusionné dans <numero_dossier maître> (ancien <ancien_numero>)'`, `deleted_by = NULL`). Pas de DELETE physique — préserve l'audit et l'historique.
5. **Journal** : insertion dans `audit_log` (`action='merge_patient'`, `table_name='patients'`, `row_id=master_id`, détails JSON avec liste des doublons fusionnés et tables touchées).

## Prévention des futurs doublons

Index unique partiel sur `patients(ancien_numero_dossier)` filtré `WHERE ancien_numero_dossier IS NOT NULL AND deleted_at IS NULL AND trim(ancien_numero_dossier) <> ''`. La saisie de nouveau patient garde déjà l'avertissement de doublon existant (étape précédente du projet) ; l'index ajoute une garantie côté base.

## Mise en œuvre

Une seule migration SQL idempotente :

- Bloc `DO $$ ... $$` qui boucle sur tous les groupes `ancien_numero_dossier` ayant `COUNT(*) > 1` (non supprimés).
- Pour chaque groupe : détermine `master_id`, complète les NULL, réaffecte les 13 tables, soft-delete les doublons, écrit l'entrée d'audit.
- Crée ensuite l'index unique partiel.

Pas de changement côté front : les écrans Patients/Consultations/Hospitalisations/Interventions/Programme opératoire/VPA filtrent déjà `deleted_at IS NULL` ou ré-affichent par `patient_id` — donc une fois les FK réaffectées, le maître affiche automatiquement l'historique consolidé (consultations, hospitalisations, CRO, etc.).

## Vérifications post-migration

- 0 groupe avec doublons actifs sur ancien numéro.
- Total des lignes des 13 tables enfant inchangé avant/après (rien perdu, juste réaffecté).
- Sondage sur 1-2 fiches maîtres : historique complet visible.

## Détails techniques

- Soft-delete plutôt que DELETE : conserve l'historique, réversible, compatible avec les politiques RLS existantes (`deleted_at IS NULL` filtre déjà partout).
- Index unique partiel (pas contrainte) : autorise les fiches archivées à garder leur ancien numéro sans bloquer l'index.
- Migration tournée en une seule transaction côté Supabase ; en cas d'échec, rollback complet.
