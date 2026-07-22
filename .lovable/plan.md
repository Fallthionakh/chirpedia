## Objectif

1. **Fusion rétroactive** de tous les patients partageant le même **nom + prénom + téléphone** (parent ou urgence) : garder un seul patient, réattacher tout son parcours, conserver les données les plus récentes et compléter les champs vides avec les anciennes.
2. **Détection à la saisie** : à la création (ou édition) d'un patient, proposer immédiatement les doublons potentiels selon plusieurs champs indexés (nom, prénom, ancien n° dossier, tél parent, tél urgence, date de naissance).

État actuel : 13 groupes de doublons détectés (26 patients concernés) sur `nom + prénom + téléphone_parent` normalisés.

## 1. Fusion rétroactive (migration SQL)

Critère de regroupement (normalisé : accents/casse/espaces ignorés, téléphone = chiffres uniquement) :
- `nom` + `prenom` identiques
- ET au moins un téléphone commun (`telephone_parent` ou `telephone_urgence`)

Pour chaque groupe :
- **Patient survivant** = le plus récent (`date_enregistrement` puis `created_at` DESC).
- **Champs** : conserver ceux du survivant ; pour chaque champ NULL/vide, remplir avec la valeur non-vide la plus récente parmi les doublons (identité, adresse, structure, antécédents, devenir, ancien n° dossier, dates, etc.).
- **Ancien numéro** : si le survivant n'en a pas et qu'un doublon en avait un, le récupérer.
- **Parcours réattaché** (mise à jour `patient_id → survivant`) sur toutes les tables liées :
  `consultations`, `hospitalisations`, `interventions`, `vpa_requests`, `programmation_interventions`, `rendez_vous`, `prescriptions`, `specialty_prescriptions`, `traitements`, `examens`, `exam_files`, `intervention_files`, `patient_documents`, `operative_reports`, `hospital_surveillance`, `consultation_diagnostics` (via consultation), `vpa_exam_items` (via vpa), `vpa_history` (via vpa).
- **Doublons** : `soft delete` (`deleted_at`, `deletion_reason = 'Fusion doublon → <id survivant>'`) — pas de suppression physique, pour préserver l'historique et l'audit.
- **Journal** : chaque fusion écrite dans `audit_log` avec l'ID survivant, les IDs fusionnés et le résumé des champs comblés.

Migration idempotente : ne fusionne que si le survivant n'est pas déjà l'unique restant.

## 2. Détection à la saisie (frontend)

Fichiers concernés : `src/components/PatientForm.tsx` et `src/routes/_authenticated/patients/nouveau.tsx`.

À chaque changement (debounce 300 ms) sur un des champs indexés, requête `patients` filtrée par similarité :
- `nom` (ilike, tokens)
- `prenom` (ilike, tokens)
- `numero_dossier` / `ancien_numero_dossier` (suite exacte)
- `telephone_parent` / `telephone_urgence` (chiffres uniquement, égalité stricte des 8 derniers chiffres)
- `date_naissance` (égalité stricte si renseignée)

Panneau « Doublons potentiels » (au-dessus du bouton Enregistrer) listant chaque candidat avec les champs qui matchent surlignés, et deux actions :
- **Ouvrir la fiche** (navigation).
- **Utiliser ce patient** (annule la création, sélectionne l'existant si le formulaire est appelé depuis un flux « nouveau patient inline »).

Bloquant seulement si le score dépasse un seuil élevé (nom+prénom+téléphone identiques) — sinon simple avertissement, l'utilisateur peut forcer la création.

## 3. Vérification

- Après migration : `SELECT count(*)` sur les groupes nom+prénom+tél → 0.
- Ouvrir un patient fusionné : voir toutes ses consultations/hospitalisations/VPA/RDV historiques dans son dossier.
- Rapports : compter les patients uniques, pas de doublons.
- Créer un nouveau patient avec un nom/tél existants → le panneau de doublons apparaît.

## Détails techniques

- Normalisation SQL sans extension : `lower(trim(...))` + `regexp_replace(tel, '\D', '', 'g')`, comparaison sur les 8 derniers chiffres du téléphone pour tolérer les préfixes.
- Fonction PL/pgSQL `merge_patient_duplicates()` exécutée une fois dans la migration ; réutilisable si de futurs doublons apparaissent.
- Aucune modification des politiques RLS.
- Aucun changement de schéma (pas de nouvelle colonne).
