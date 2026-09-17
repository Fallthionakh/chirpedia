# Interprétation des constantes et résumé médical

Ajouter, dans l'onglet Résumé du dossier patient et dans le PDF « Dossier complet », deux nouveaux blocs : l'interprétation des dernières constantes et un résumé médical.

## 1. Interprétation des constantes

Source : les constantes de surveillance enregistrées pendant les hospitalisations du patient (température, tension artérielle, pouls, fréquence respiratoire, diurèse, poids), la plus récente servant de référence.

Affichage :
- Une ligne par constante : valeur, date de la mesure, et une pastille « Normale », « Basse », « Élevée » ou « Critique ».
- Les seuils dépendent de l'âge du patient (nouveau-né, nourrisson, petit enfant, enfant, adolescent) selon les repères pédiatriques usuels : fièvre à partir de 38 °C, hypothermie sous 36 °C, tachycardie/bradycardie, polypnée/bradypnée, hypotension selon l'âge.
- Sous le tableau, un paragraphe rédigé automatiquement qui reprend les anomalies en langage clair, par exemple : « Fièvre à 38,7 °C avec tachycardie à 148/min ; tension et fréquence respiratoire dans les normes pour l'âge. »
- Si aucune constante n'est enregistrée, le bloc n'apparaît pas.
- Mention « Interprétation indicative, à confirmer par le clinicien. »

## 2. Résumé médical

Deux parties :
- **Synthèse automatique** : paragraphe construit à partir du dossier — identité et âge, antécédents renseignés, diagnostics rencontrés, hospitalisations et interventions marquantes, traitements en cours, devenir. Seules les rubriques renseignées apparaissent.
- **Commentaire du médecin** : zone de texte libre enregistrée dans le dossier du patient, avec bouton Enregistrer et mention « Mis à jour le JJ/MM/AAAA par X ». Modifiable par les profils soignants ; en lecture seule pour la secrétaire.

## 3. Dossier complet (PDF)

Deux nouvelles sections avant la synthèse globale existante :
- « Interprétation des constantes » : tableau des dernières constantes avec l'état de chacune, puis le paragraphe d'interprétation.
- « Résumé médical » : la synthèse automatique puis le commentaire du médecin s'il est renseigné.

Les sections sont omises si les données correspondantes sont absentes, conformément au comportement déjà en place.

## Détails techniques

- Migration : `ALTER TABLE public.patients ADD COLUMN resume_medical text, resume_medical_maj_le timestamptz, resume_medical_par uuid` ; RLS existantes inchangées (mise à jour déjà permise aux profils autorisés).
- Nouveau module `src/lib/vital-signs.ts` : `ageBandFor(patient)`, seuils par tranche d'âge, `interpretVitals(surveillance, patient)` → `{ rows: {label, value, status, hint}[], summary: string }`.
- Nouveau module `src/lib/medical-summary.ts` : `buildMedicalSummary({ patient, consultations, hospis, intervs, traitements })` → texte, réutilisé par l'onglet et le PDF.
- `src/components/patient/ResumeTab.tsx` : chargement des dernières constantes via `hospital_surveillance` jointes aux hospitalisations du patient (`deleted_at is null`, tri `observation_date desc`), rendu des deux nouveaux blocs et du champ commentaire (`useIsSecretaire` pour la lecture seule).
- `src/lib/dossier-complet-pdf.ts` : réutilise les deux modules, ajoute les sections via les helpers `sectionTitle`/`compactTable`/`kvTable` existants.
- Vérification `bunx tsgo --noEmit`.
