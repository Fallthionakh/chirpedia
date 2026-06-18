# Lot 2 — Interventions & Compte rendu opératoire

Aucune table existante n'est modifiée. Aucune RLS/rôle/compte n'est touché. Deux nouvelles tables sont créées avec le même modèle d'accès que les autres tables cliniques (authenticated = lecture/écriture).

## 1. Navigation « Interventions réalisées → dossier patient »

Fichier modifié : `src/routes/_authenticated/interventions/index.tsx`
- Conserver tous les filtres déjà appliqués (recherche patient, dates) dans l'URL via `search` params validés (Zod).
- Quand on clique sur une ligne (ou le nom du patient) : redirection vers le dossier patient sur l'onglet **Intervention**, en passant aussi l'`intervention_id` à ouvrir et un `back=` contenant les filtres encodés.

Fichier modifié : `src/routes/_authenticated/patients/$id.tsx`
- Accepter des `search` params `tab=interventions`, `intervention_id`, `back` (URL de retour vers la liste filtrée).
- Sélectionner automatiquement l'onglet et l'intervention demandée.
- Ajouter un bouton **« ← Retour à la liste des interventions réalisées »** visible uniquement quand `back` est présent ; il restaure exactement la même URL filtrée.

## 2. Onglet « Intervention » enrichi (dossier patient)

Fichier modifié : `src/routes/_authenticated/patients/$id.tsx` (composant `InterventionsTab`)
- Liste chronologique : date, type, chirurgien (lien date cliquable).
- Au clic sur la date : panneau de détail affichant tous les champs demandés :
  date, dx préop, dx postop, type, chirurgien, anesthésiste, compte rendu, actes/évolution, complications, observation post-op, **+ comptes rendus opératoires structurés associés** (voir module CRO ci-dessous), **+ documents associés** (table `intervention_files`).
- Bouton « Imprimer » (déjà présent via `IntervReportingDialog`) conservé et enrichi du CRO si présent.

## 3. Nouveau module : Compte rendu opératoire (CRO)

Nouvelles tables (créées via migration) :

```
operative_reports
  id, intervention_id (FK interventions, ON DELETE CASCADE),
  patient_id (FK patients), report_date,
  surgeon, assistants, anesthetist,
  preoperative_diagnosis, postoperative_diagnosis,
  indication, procedure_type,
  operative_description (texte long),
  incidents, complications,
  specimens, drains,
  postoperative_instructions, conclusion,
  signature, created_by, created_at, updated_at

intervention_files
  id, intervention_id (FK), patient_id (FK),
  file_name, file_type, file_path,
  uploaded_by, uploaded_at
```

GRANT/policies identiques aux autres tables cliniques (authenticated full access, service_role all). Bucket de stockage **réutilise `examens`** (déjà privé) dans un sous-dossier `interventions/{intervention_id}/`.

Composants nouveaux :
- `src/components/OperativeReportDialog.tsx` — formulaire de saisie/édition d'un CRO lié à une intervention.
- `src/lib/operative-report-pdf.ts` — génération PDF (jsPDF + autoTable) avec en-tête « CHIRPED — Service de Chirurgie Pédiatrique » et titre « Compte rendu opératoire », blocs Identification patient / Intervention / Description / Suites / Signature.
- Hook d'upload de fichiers attachés (multi-sélection JPG/PNG/PDF) via la table `intervention_files`.

Comportement dans l'onglet Intervention :
- Bouton « + Compte rendu opératoire » sur chaque intervention sans CRO.
- Si un CRO existe : badge « CRO », boutons **Consulter**, **Modifier**, **Imprimer**, **Exporter PDF**.

## 4. Intégration au dossier VPA

Fichier modifié : `src/components/PrescriptionDialog.tsx` (onglet VPA existant)
- Nouvelle section « Comptes rendus opératoires du patient » : liste automatique de tous les CRO du patient avec date, dx postop, type, chirurgien + boutons Consulter / Imprimer / Exporter PDF.
- Lecture seule depuis le VPA (pas de création depuis cet écran).

## 5. Résumé du dossier patient

Fichier modifié : `src/routes/_authenticated/patients/$id.tsx` (onglet Infos)
- Ajouter une carte « Dernier compte rendu opératoire » affichant date d'intervention, dx postop, intervention réalisée, chirurgien. Lien « Voir le CRO ».

## 6. Tests visuels après build

- Liste interventions → ligne → atterrissage sur l'onglet Intervention du patient ; bouton Retour fonctionnel et restaure les filtres.
- Création/édition CRO, génération PDF (vérification visuelle de la mise en page).
- VPA affiche bien la liste des CRO du patient.
- Résumé affiche le dernier CRO.

## Hors-scope Lot 2 (traité plus tard)

- Lot 3 : nouveaux types de prescription (plâtre, kiné, dilatations).
- Lot 4 : module Gestion des lits.

## Détails techniques

- Routes : pas de nouvelle route, tout passe par `search` params sur les routes existantes.
- DB : 2 nouvelles tables avec triggers `update_updated_at_column`. `operative_reports` indexée sur `intervention_id` et `patient_id`.
- PDF : pattern identique à `prescriptions-pdf.ts` (jsPDF déjà installé).
- Aucun changement de RLS sur les tables existantes ni sur les comptes utilisateurs.
