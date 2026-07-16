## Objectif

1. Ajouter un champ **Numéro de dossier d'hospitalisation** dans le formulaire de nouvelle hospitalisation.
2. Unifier l'interface : dans le dossier patient, remplacer « Nouvelle hospitalisation » par un bouton **Hospitaliser** qui ouvre exactement le même formulaire que `Hospitalisations → Nouvelle hospitalisation` (pré-rempli avec le patient).
3. Ajouter l'**export PDF et Excel** de la liste des hospitalisations.

## Modifications

### 1. Base de données
- Migration : ajouter la colonne `numero_dossier_hospitalisation` (text, unique, nullable) sur `public.hospitalisations` + index unique partiel (ignorer NULL et supprimés).
- Optionnel : séquence/format auto-suggéré côté client (ex. `HOSP-AAAA-XXXX`) mais le champ reste éditable manuellement.

### 2. `src/routes/_authenticated/hospitalisations/nouveau.tsx`
- Ajouter le champ « N° dossier hospitalisation * » en haut du formulaire.
- Pré-génération automatique (préfixe + année + compteur basé sur `count` du mois) modifiable.
- Validation d'unicité avant insert (message clair si doublon).
- Accepter un paramètre `?patientId=...` (search param) pour pré-sélectionner le patient et masquer/verrouiller le picker quand il est fourni.

### 3. Dossier patient (`src/routes/_authenticated/patients/$id.tsx` et/ou `$id.dossier.tsx`)
- Renommer le bouton/onglet « Nouvelle hospitalisation » en **« Hospitaliser »**.
- Rediriger vers `/hospitalisations/nouveau?patientId=<id>` au lieu d'ouvrir un dialogue local.
- Supprimer l'ancien formulaire inline redondant du dossier patient (garder uniquement la liste des hospitalisations du patient).

### 4. Export PDF + Excel — `src/routes/_authenticated/hospitalisations/index.tsx`
- Ajouter deux boutons **Exporter PDF** et **Exporter Excel** à côté du CSV existant, respectant les filtres actifs.
- PDF : `src/lib/hospitalisations-pdf.ts` (jsPDF + autoTable) — colonnes : N° dossier hosp., patient, N° dossier patient, date entrée, date sortie, service, lit, diagnostic, statut.
- Excel : utiliser `xlsx` (déjà utilisable) ou `exceljs`. Générer un `.xlsx` avec en-tête gras et largeurs auto.
- Ajouter la dépendance manquante via `bun add` (jspdf-autotable et/ou xlsx si non présents).

## Points techniques
- Le format du n° de dossier hospitalisation reste libre mais unique ; suggestion automatique = `HOSP-{YYYY}-{seq}`.
- Le param `patientId` est validé dans le loader et le PatientPicker est remplacé par un bloc lecture seule si présent.
- Les exports respectent exactement les lignes visibles après filtres (mêmes règles que le CSV actuel).

## Questions ouvertes
Aucune bloquante — j'implémente avec un format `HOSP-YYYY-####` auto-généré et modifiable. Dis-moi si tu préfères un autre format.
