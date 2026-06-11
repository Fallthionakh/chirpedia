## Objectif
Remplacer la liste "Derniers patients" du tableau de bord par un **agenda de rendez-vous**, et ajouter un **planificateur d'interventions chirurgicales** avec export PDF.

## 1. Base de données (migration)

Nouvelle table `rendez_vous` :
- `patient_id` (fk patients), `date_rdv` (date), `heure_rdv` (time, optionnel)
- `motif` (text), `type` (`consultation`|`hospitalisation`|`intervention`|`autre`)
- `statut` (`prevu`|`annule`|`reporte`|`honore`), `commentaire`
- `created_by` (auth.uid), timestamps

Nouvelle table `programmation_interventions` :
- `patient_id` (fk), `date_prevue` (date), `heure_prevue` (time)
- `type_intervention` (text, alimenté par liste `types_interventions`)
- `chirurgien`, `salle`, `statut` (`programme`|`annule`|`reporte`|`realise`)
- `commentaire`, timestamps

Nouvelle table `types_interventions` :
- `nom` (unique, citext-like via index unique lower())
- Pour la liste déroulante avec ajout à la volée.

Toutes : RLS activée, GRANT authenticated+service_role, policies par rôle (lecture pour tous authentifiés, écriture pour médecin/chirurgien/admin).

## 2. Tableau de bord — Agenda

- **Supprimer** le bloc "Derniers patients enregistrés".
- **Ajouter** un calendrier mensuel (composant `Calendar` shadcn, mode month) :
  - Badge sur chaque date indiquant le **nombre de RDV**.
  - Clic sur une **date vide** → ouvre dialog "Nouveau rendez-vous" (recherche patient via `PatientPicker` + motif + heure + type → bouton "Ajouter rendez-vous").
  - Clic sur une **date avec RDV** → ouvre dialog listant les RDV du jour :
    - Pour chaque RDV : nom patient, heure, motif, statut.
    - Actions : **Annuler**, **Reprogrammer** (date picker), **+ Nouveau RDV**.
    - Clic sur le patient → mini-menu "Consultation / Hospitalisation / Intervention" qui redirige vers `/consultations/nouveau?patient=ID`, etc. (les pages `nouveau` accepteront un param `patient` pour pré-sélectionner).

## 3. Interventions — Programmation

Sur `/interventions`, à côté de "Nouvelle intervention" :
- **Bouton "Programmer"** → dialog :
  - Recherche patient (PatientPicker), date (Calendar), heure, **type d'intervention** (Combobox sur `types_interventions` avec bouton "Ajouter" si absent), chirurgien, salle, commentaire.
  - Enregistre dans `programmation_interventions`.
- **Nouvel onglet/section "Programme opératoire"** :
  - Liste des interventions programmées (filtrable par période début/fin).
  - Actions par ligne : **Voir** (dialog détail), **Modifier**, **Annuler**, **Reporter**, **Marquer réalisée** (crée une vraie `intervention` pré-remplie).
  - Bouton **"Télécharger PDF"** : génère via `jspdf` + `jspdf-autotable` le programme de la période sélectionnée (entête CHIRPED, tableau date/heure/patient/type/chirurgien/salle).

## 4. Pré-sélection patient sur les pages "nouveau"

`consultations/nouveau`, `hospitalisations/nouveau`, `interventions/nouveau` : lire `?patient=<id>` depuis `Route.useSearch()` et pré-charger ce patient.

## 5. Fichiers

Nouveaux :
- `supabase/migrations/<ts>_rdv_programmation.sql`
- `src/components/RdvDialog.tsx`, `src/components/RdvJourDialog.tsx`
- `src/components/ProgrammerInterventionDialog.tsx`
- `src/lib/rdv.ts`, `src/lib/programmation.ts`
- `src/routes/_authenticated/interventions/programme.tsx` (liste + PDF) — ou intégrer comme onglet dans `interventions.tsx`

Modifiés :
- `src/routes/_authenticated/dashboard.tsx` (agenda à la place de la liste)
- `src/routes/_authenticated/interventions.tsx` (bouton Programmer + lien programme)
- `src/routes/_authenticated/consultations/nouveau.tsx`, `hospitalisations/nouveau.tsx`, `interventions/nouveau.tsx` (param `?patient=`)

Dépendances : `jspdf`, `jspdf-autotable` (si pas déjà présentes).

Confirmez-vous ce plan ?
