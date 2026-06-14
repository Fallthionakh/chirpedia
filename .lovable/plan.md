
## Objectifs

1. **Programme opératoire (VPA)** : bouton "Programmer" entre Hospitalisations et Interventions, avec formulaire (date, N° VPA, date VPA, responsable VPA, type d'intervention, note).
2. **Prescriptions imprimables** (laboratoire + imagerie) dans Nouvelle consultation et Hospitalisation, avec en-tête patient + diagnostic principal, impression et téléchargement PDF.
3. **Délais en consultation** : ajouter `date_survenue` et `date_premier_soin`, calculer et afficher *délai de consultation* et *délai de prise en charge*.
4. **Liste déroulante des pathologies** réutilisée (déjà via `DiagnosticsPicker` — confirmer l'usage dans hospitalisation/intervention).
5. **Zéro régression** : conserver tout l'existant (agenda, RDV auto, routage, auth).

---

## 1. Base de données (migration unique)

**`programmation_interventions`** — ajouter colonnes :
- `numero_vpa` (integer)
- `date_vpa` (date)
- `responsable_vpa` (text)
- `note` (text)
- `type_intervention_id` (uuid, FK `types_interventions`, nullable — déjà couvert par `type_intervention` texte mais on permet sélection liste)

**`consultations`** — ajouter :
- `date_survenue` (date)
- `date_premier_soin` (date)
- (les délais sont calculés côté UI, pas stockés)

**`prescriptions`** — nouvelle table :
- `id`, `patient_id`, `consultation_id?`, `hospitalisation_id?`, `date_prescription`, `type` enum('laboratoire','imagerie'), `diagnostic_principal` (snapshot text), `examens` (text[]), `notes` (text), `created_by`, `created_at`, `updated_at`
- RLS + GRANT standard (authenticated + service_role), policies basées sur `auth.uid()` et rôles existants.

**`catalogue_examens`** — nouvelle table de référence pour autocompletion future :
- `id`, `nom`, `categorie` ('laboratoire'|'imagerie'), `actif`
- Seed avec la liste fournie (NFS, CRP, PCT, GS/RH, TP/TCK, Calcémie, Bili total/conjuguée, GGT, Alpha foeto, BHCG, CA 125, Urée/créat, Iono protéines, Iono sanguin, Électrophorèse hémoglobine, Électrophorèse protéines, Protéinurie 24h, Vit D, Calciurie, ECBU + antibiogramme, IDR, Tubage gastrique, Caryotype) et imagerie (Radiographie, Échographie, Scanner, IRM, TDM).

---

## 2. UI — Programme opératoire

**`src/routes/_authenticated/programme-operatoire/index.tsx`** (nouvelle route)
- Listing du programme avec filtres date.
- Bouton **Programmer** → ouvre dialog avec :
  - `PatientPicker`
  - Date de l'intervention (date)
  - N° VPA (number), Date VPA (date), Responsable VPA (text)
  - Type d'intervention : `<select>` depuis `types_interventions` + bouton "Ajouter" si absent
  - Note (textarea)
- Actions : éditer, supprimer, marquer réalisé.

**Navigation** (`AppLayout`) : insérer "Programme opératoire" entre Hospitalisations et Interventions.

---

## 3. UI — Prescriptions

**`src/components/PrescriptionDialog.tsx`** (nouveau, réutilisable)
- Props : `patient`, `diagnosticPrincipal`, `consultationId?`, `hospitalisationId?`.
- Onglets : Laboratoire | Imagerie.
- Liste cochable d'examens (depuis `catalogue_examens`) + champ "Ajouter examen libre".
- Notes libres.
- Actions : **Enregistrer**, **Imprimer**, **Télécharger PDF**.

**PDF** : `jsPDF` + `jspdf-autotable` (déjà installés).
- En-tête : logo/nom service, "BULLETIN DE PRESCRIPTION — LABORATOIRE / IMAGERIE"
- Bloc patient : Nom, prénom, N° dossier, âge, sexe, téléphone
- Diagnostic principal
- Tableau des examens demandés
- Notes, date, signature

**Intégration** :
- `consultations/nouveau.tsx` : bouton "Prescrire examens" (après enregistrement de la consult).
- `hospitalisations/nouveau.tsx` & page de détail : même bouton.

---

## 4. UI — Consultation : dates et délais

Dans `consultations/nouveau.tsx` :
- Ajouter `date_survenue` et `date_premier_soin` (inputs date).
- Affichage temps réel :
  - **Délai de consultation** = `date_consultation - date_survenue` (en jours)
  - **Délai de prise en charge** = `date_premier_soin - date_consultation` (en jours)
- Stockés en base, affichés également dans la fiche patient / liste consultations.

---

## 5. Liste déroulante Pathologies

- `DiagnosticsPicker` existe déjà → vérifier qu'il est utilisé dans `hospitalisations/nouveau.tsx` (champs diagnostic entrée/sortie) et `interventions/nouveau.tsx` (diagnostic pré/post-op). Sinon, l'ajouter.

---

## 6. Non-régression

- Ne pas toucher : agenda (`dashboard.tsx`), routage auth, `route.tsx` `_authenticated`, fichiers Supabase auto-générés.
- Migration additive uniquement (pas de DROP, pas de RENAME).
- Toutes les nouvelles colonnes sont nullable → inserts existants restent valides.
- `routeTree.gen.ts` régénéré automatiquement.

---

## Détails techniques

**Fichiers créés** :
- `supabase/migrations/<ts>_programme_prescriptions.sql`
- `src/routes/_authenticated/programme-operatoire/index.tsx`
- `src/components/PrescriptionDialog.tsx`
- `src/lib/prescriptions-pdf.ts`

**Fichiers modifiés** :
- `src/components/AppLayout.tsx` (nav)
- `src/routes/_authenticated/consultations/nouveau.tsx` (dates + délais + bouton prescription)
- `src/routes/_authenticated/hospitalisations/nouveau.tsx` et `index.tsx` (DiagnosticsPicker + prescription)
- `src/routes/_authenticated/interventions/nouveau.tsx` (DiagnosticsPicker)
- `src/routes/_authenticated/dashboard.tsx` (lien programme opératoire, sans casser RDV intervention)

**Validation Zod** sur tous les inputs (numero_vpa numérique, longueurs max, etc.).

---

Confirmez-vous ce plan ? Une fois validé, j'implémente d'un trait.
