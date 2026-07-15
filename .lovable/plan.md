## Problème
Le patient Lamine Kadam (CHP-000518) apparaît 2 fois dans la liste des hospitalisés : deux enregistrements identiques créés à 9 secondes d'intervalle (66d78c88… et 4f0cd544…), même lit `9_1`, même service `CHIR PED`, même date d'entrée. Cause probable : double-clic sur « Enregistrer » — le contrôle applicatif `activeHosp` a été chargé avant les deux clics et n'a pas bloqué le second insert.

## Correctif immédiat (données)
- Supprimer (soft-delete via `hospitalization_status = 'cloturee'`, `date_sortie = date_entree`) le doublon le plus récent (`4f0cd544-65e8-458e-970f-f311225cfe43`), en conservant le premier enregistrement.

## Prévention (schéma DB)
Migration SQL ajoutant deux index uniques partiels sur `public.hospitalisations` :
1. `UNIQUE (patient_id) WHERE date_sortie IS NULL AND hospitalization_status <> 'cloturee'` — un patient ne peut avoir qu'une hospitalisation active.
2. `UNIQUE (service, lit) WHERE date_sortie IS NULL AND hospitalization_status <> 'cloturee' AND lit IS NOT NULL` — un même lit ne peut être occupé qu'une seule fois simultanément.

Ces contraintes empêchent définitivement les doublons même en cas de double-clic ou de course entre plusieurs onglets.

## Prévention (UI)
Dans `src/routes/_authenticated/hospitalisations/nouveau.tsx` :
- Désactiver le bouton « Enregistrer » dès le premier clic (utiliser `saving` comme garde stricte) et redirection immédiate après succès pour éviter tout second déclenchement.
- Re-vérifier `activeHosp` juste avant l'insert (requête fraîche) plutôt que se fier à l'état chargé au montage.
- Traduire l'erreur unique violation Postgres (`23505`) en message clair : « Une hospitalisation est déjà en cours pour ce patient / ce lit est déjà occupé. »

## Livrables
- 1 migration SQL (nettoyage doublon + 2 index uniques partiels).
- Édition de `hospitalisations/nouveau.tsx` (garde saving + re-check + gestion erreur 23505).
