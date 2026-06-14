## Objectif

Afficher dans la **fiche détail d'une consultation existante** :
- les dates `date_consultation`, `date_survenue`, `date_premier_soin` et les **délais calculés** (consultation & prise en charge) ;
- un bloc **Prescriptions** avec bouton « Prescrire des examens » (laboratoire/imagerie) et la liste des prescriptions déjà créées, chacune avec **Imprimer** et **Télécharger PDF**.

## 1. Nouvelle route

`src/routes/_authenticated/consultations/$id.tsx`
- Charge la consultation + patient + diagnostics (principal/secondaires) + prescriptions liées.
- Affiche :
  - **En-tête** : patient (lien dossier), date de consultation.
  - **Bloc Dates & délais** : `date_consultation`, `date_survenue`, `date_premier_soin` + délais recalculés côté UI (même fonction `diffJours`).
  - **Bloc Clinique** : motif, plaintes, examen clinique, diagnostics, conduite à tenir.
  - **Bloc Prescriptions** : bouton « Prescrire des examens » (ouvre `PrescriptionDialog` avec `consultationId`), tableau des prescriptions existantes (date, type, nb examens, actions Imprimer / Télécharger).
- `errorComponent` + `notFoundComponent` standard.

## 2. Liste des consultations

`src/routes/_authenticated/consultations/index.tsx` :
- Rendre chaque ligne cliquable (lien vers `/consultations/$id`) + petit chevron à droite.

## 3. Réutilisation PDF

Ajouter dans `src/lib/prescriptions-pdf.ts` une fonction `printPrescriptionRecord(id)` qui :
- relit la prescription par `id` (patient_id, type, examens, diagnostic_principal, notes, date_prescription) ;
- appelle `generatePrescriptionPdf(...)` puis `doc.save(...)` ou `doc.autoPrint()+window.open(bloburl)`.

Les boutons de la fiche détail appellent ces helpers — pas besoin de réouvrir le dialog.

## 4. Non-régression

- Aucun changement de schéma BD (colonnes et table `prescriptions` déjà présentes).
- Aucun fichier auto-généré modifié manuellement (`routeTree.gen.ts` régénéré).
- `consultations/nouveau.tsx`, `PrescriptionDialog`, `prescriptions-pdf` inchangés (extension seulement).

## Fichiers

**Créés** :
- `src/routes/_authenticated/consultations/$id.tsx`

**Modifiés** :
- `src/routes/_authenticated/consultations/index.tsx` (lignes cliquables vers détail)
- `src/lib/prescriptions-pdf.ts` (helper `printPrescriptionRecord` / `downloadPrescriptionRecord`)
