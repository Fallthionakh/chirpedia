## Objectif

Introduire un flux "Mise en observation" parallèle à l'hospitalisation, avec une file d'attente "Patients à admettre" alimentée depuis l'issue de la consultation.

## 1. Base de données (migration)

- Ajouter à `hospitalisations` :
  - `type_sejour` text ('hospitalisation' | 'observation'), défaut 'hospitalisation'
  - `pending_admission` boolean, défaut false — marque les fiches créées depuis la consultation mais pas encore admises (pas de lit/date d'entrée réelle)
- Ajouter à `consultations.issue` (contrainte texte libre déjà, sinon élargir) les valeurs `hospitalisation` et `observation` côté UI.
- Index partiel pour lister rapidement les admissions en attente.
- Les policies RLS existantes couvrent (même table).

## 2. Issue de la consultation

Dans `consultations/nouveau.tsx` :
- Ajouter deux options : **Hospitalisation** et **Mise en Observation**.
- À l'enregistrement, si l'issue = hospitalisation OU observation → créer une ligne `hospitalisations` avec :
  - `pending_admission=true`, `type_sejour` correspondant
  - `patient_id`, `motif`, `diagnostic_entree` pré-remplis depuis la consultation
  - pas de lit, pas de `date_entree` finale (mettre date du jour par défaut mais éditable à l'admission)
- Toast confirmant l'ajout à la file "Patients à admettre".

## 3. Liste "Patients à admettre"

Nouveau bloc / onglet dans `hospitalisations/index.tsx` (Tabs : **À admettre** · **Hospitalisations en cours** · **Mise en observation** · **Clôturées**).

Onglet À admettre :
- Colonnes : Patient, Type demandé (Hosp/Observation), Motif, Diagnostic, Date consultation, Actions.
- Action **Admettre** → ouvre un dialogue avec : choix du type final (Hospitalisation / Observation), Lit (`BedPicker`), Date + Heure d'entrée, Motif, Diagnostic d'entrée, Observations.
- À la validation : `UPDATE` la ligne (`pending_admission=false`, lit, date_entree horodatée, type_sejour, champs édités). Le patient passe alors dans l'onglet correspondant.

## 4. Onglet "Mise en observation"

Même structure que la liste hospitalisation actuelle, filtrée sur `type_sejour='observation'` AND `pending_admission=false` AND `date_sortie IS NULL`. Actions identiques (voir, clôturer, exeat, etc.).

## 5. Rapports

Dans `rapports/hospitalisations.tsx` :
- Ajouter un filtre / bouton **Mise en observation** (basculement type_sejour).
- Le clic sur la carte "Hospitalisation" ouvre les statistiques hospit ; nouvelle carte/section symétrique pour Observations avec les mêmes groupements (période, pathologie, groupe).
- Adapter `src/lib/rapports.ts` pour scinder les métriques par `type_sejour`.

## 6. Points d'intégration divers

- Dossier patient : la timeline doit afficher les observations distinctement (badge violet "Observation").
- `PatientForm`/PatientPicker : la règle "1 hospitalisation active à la fois" reste, mais une mise en observation active bloque aussi une nouvelle demande.
- Exports CSV/PDF hospitalisations : ajouter colonne Type de séjour.

## Détails techniques

```text
consultations.issue = 'hospitalisation' | 'observation'
        │
        ▼
hospitalisations (pending_admission=true, type_sejour=?, lit=null)
        │  action "Admettre" (choix final + lit + date/heure)
        ▼
hospitalisations (pending_admission=false)
   ├─ type_sejour='hospitalisation' → onglet Hospitalisations en cours
   └─ type_sejour='observation'     → onglet Mise en observation
```

Fichiers touchés :
- Migration SQL (nouvelles colonnes + index)
- `src/routes/_authenticated/consultations/nouveau.tsx`
- `src/routes/_authenticated/hospitalisations/index.tsx` (tabs + dialogue Admission)
- `src/routes/_authenticated/hospitalisations/nouveau.tsx` (support `type_sejour`)
- `src/lib/rapports.ts` + `src/routes/_authenticated/rapports/hospitalisations.tsx`
- `src/lib/hospitalisations-export.ts` (colonne Type)
- `src/routes/_authenticated/patients/$id.tsx` (badge observation)

## Question rapide

Une **mise en observation** peut-elle être convertie en **hospitalisation** en cours de séjour (ex : patient gardé plus longtemps que prévu) ? Si oui, j'ajoute un bouton "Convertir en hospitalisation" dans l'onglet Observation. Sinon, la conversion se fait uniquement au moment de l'admission.
