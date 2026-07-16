## Contexte

- Le module « Programme opératoire » redirige déjà vers `/interventions` (onglet « Programme opératoire »).
- Le `ProgrammerDialog` (`src/routes/_authenticated/interventions/index.tsx`) restreint déjà `PatientPicker` aux patients ayant au moins une VPA `decision = 'validee'` via `includeIds={validatedIds}`.
- Aucun raccourci de programmation n'existe encore côté liste VPA.

## Objectifs

1. Verrouiller le picker patient du Programme opératoire aux VPA validées (aucune ouverture possible sur un patient sans VPA validée, même via pré-remplissage).
2. Afficher, dans la liste des VPA, une icône « Programmer » **uniquement** en face des patients dont la VPA est validée.
3. Ce clic ouvre le dialogue de programmation d'intervention pré-rempli (patient, diagnostic, intervention prévue, N°/date/responsable VPA).

## Changements

### 1. `src/routes/_authenticated/vpa/index.tsx`

- Importer `CalendarPlus` de `lucide-react` et `useNavigate`.
- Dans la colonne actions de chaque ligne du tableau VPA, ajouter, lorsque `r.decision === 'validee'` et `!r.deleted_at`, un bouton icône `CalendarPlus` (titre « Programmer l'intervention »).
- Au clic : `navigate({ to: '/interventions', search: { tab: 'programme', openProgrammer: 1, patientId: r.patient_id, vpaId: r.id, diagnostic: r.diagnostic ?? '', indication: r.intervention_prevue ?? '' } })`.
- Le flux `openProgrammer` existe déjà dans `interventions/index.tsx` (lignes 78-91) et déclenche l'ouverture du `ProgrammerDialog` avec `progPrefill`.

### 2. `src/routes/_authenticated/interventions/index.tsx` — `ProgrammerDialog`

- Attendre `validatedIds` avant d'accepter un `prefill.patientId` : si l'ID pré-rempli n'est pas dans `validatedIds`, ne pas hydrater `patient` et afficher un message « Ce patient n'a pas de VPA validée ».
- Garder `includeIds={validatedIds ?? []}` (au lieu de `undefined`) pour que le `PatientPicker` ne renvoie jamais de résultats tant que la liste n'est pas chargée, empêchant tout choix hors périmètre.
- Conserver le mode « Nouveau patient » désactivé côté programmation (un nouveau patient n'a jamais de VPA validée) : masquer le bouton `UserPlus` dans ce dialogue.

### 3. `src/routes/_authenticated/interventions/index.tsx` — onglet « Programme opératoire »

Aucune modification de requête nécessaire : la liste affiche déjà les enregistrements `programmation_interventions`, qui ne peuvent être créés que via le dialogue verrouillé. Le pré-remplissage VPA (numéro, date, responsable, diagnostic, type d'intervention) est déjà en place.

## Vérifications

- Depuis `/vpa`, l'icône « Programmer » n'apparaît que sur les lignes « Apte » (validée).
- Le clic ouvre `/interventions?tab=programme` avec le dialogue ouvert, patient verrouillé, champs VPA pré-remplis.
- Depuis `/interventions` → bouton « Programmer », le `PatientPicker` ne propose que les patients avec VPA validée.
- Un lien direct `?openProgrammer=1&patientId=<non-validé>` n'hydrate plus le patient.

## Hors périmètre

- Pas de modification du schéma DB ni des politiques RLS.
- Pas de refonte visuelle de la liste VPA ou du programme opératoire.
