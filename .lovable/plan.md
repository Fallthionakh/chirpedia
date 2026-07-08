
## Portée

Livraison en un seul lot cohérent. Aucune régression sur les modules existants : les modifications sont additives (nouveaux onglets, préremplissages, filtres) ou remplacent uniquement le comportement explicitement demandé.

## 1. Dossier patient — nouveaux onglets

Fichier : `src/routes/_authenticated/patients/$id.tsx`

Élargir `Tab` et le `validateSearch` à :
`infos | consultations | hospitalisations | vpa | programme | examens | prescriptions | documents`
(les onglets `interventions` et `prescriptions` existants sont conservés — `interventions` reste comme alias/redirection vers `programme` pour ne pas casser les liens existants).

Ajout d'un compteur par onglet (déjà en place pour c/h/i/e ; ajout `v` VPA, `p` programme, `d` documents).

### 1.1 Onglet VPA (nouveau)
- Liste chronologique via `vpa_requests` filtrée `patient_id = id`.
- Colonnes : N° VPA (`id` court ou `numero` si présent), Date (`created_at` / `rdv_date`), Responsable (`anesthesiste_nom`), Statut (mapping existant), Type d'intervention (`intervention_prevue`).
- Actions par ligne : Voir (→ `/vpa/$id`), Imprimer / Export PDF (via `generateVpaSummaryPdf` de `src/lib/vpa-pdf.ts`).
- Bouton **Nouvelle VPA** → `/vpa/nouveau?patient_id=…&consultation_id=<dernière>` avec pré-sélection patient + diagnostic + consultation associée.

### 1.2 Onglet Programme opératoire (nouveau)
- Liste `programmation_interventions` filtrée par `patient_id`.
- Colonnes : Date prévue, Intervention, Chirurgien, Salle, Statut, N° programme.
- Icône Œil → ouvre en dialog le résumé de la VPA validée liée (via lookup `vpa_requests` la plus récente `decision = 'validee'`).
- Bouton **Programmer une intervention** → nouveau dialog / route `programmation` avec patient pré-rempli et pré-remplissage depuis la VPA validée (Diagnostic, N° VPA, Date VPA, Responsable VPA).

### 1.3 Onglet Examens (nouveau)
- Liste `examens` filtrée `patient_id`, colonnes : Date, Examen, Prescripteur, Statut, Résultat disponible.
- Voir : ouverture fiche examen (dialog existant / `exam_files`).
- Bouton **Nouvel examen** → réutilise `PrescriptionDialog` avec `patientId` et `prescripteur = auth.uid()`.

### 1.4 Onglet Documents (nouveau)
- Agrège `exam_files` + `intervention_files` du patient. Actions : ouvrir / télécharger. Lecture seule (pas de nouvelle fonctionnalité d'upload globale).

## 2. Programme opératoire — corrections

Fichiers : `src/routes/_authenticated/interventions/index.tsx`, `src/routes/_authenticated/interventions/nouveau.tsx`, `src/lib/permissions.ts`, dialog de programmation (composant existant `Programmer`).

- **Suppression cohérente** : à la suppression d'une entrée `programmation_interventions`, invalider les caches (React Query keys `["programme"]`, `["interventions"]`, `["patient", id, "programme"]`) et faire un refetch immédiat. Vérifier la RLS `DELETE` pour les rôles concernés.
- **Filtre "patient avec VPA validée"** : dans `PatientPicker` de `interventions/nouveau.tsx` et du dialog "Programmer", remplacer la liste `programmeIds` par les `patient_id` distincts de `vpa_requests` avec `decision = 'validee'`. Message d'aide mis à jour.
- **Auto-remplissage** depuis la VPA validée la plus récente du patient : Diagnostic (`diagnostic`), N° VPA (id court), Date VPA (`date_realisation_vpa` ou `rdv_date`), Responsable (`anesthesiste_nom`). Ces champs sont ajoutés (readonly) au formulaire de programmation et à `interventions/nouveau.tsx`.
- **Dialog Programmer** :
  - Champ *Type d'intervention* : combobox libre (autoriser saisie personnalisée en plus des options du catalogue).
  - Réordonner : **Diagnostic en haut** du formulaire.
  - **Supprimer le champ Indication** (préserver la colonne DB, simplement ne plus l'afficher/saisir — pas de migration).
- **Rôle Secrétaire** : déjà en place (`programme.read/write`, `interventions.read`). Vérifier que l'onglet Programme opératoire du dossier patient est visible pour la secrétaire.
- **Impression du programme** : le bouton "Imprimer le programme" filtre par la date sélectionnée dans le sélecteur de date déjà présent — n'inclure dans le PDF que les lignes `date_prevue = date choisie`.

## 3. VPA — améliorations formulaire

Fichier : `src/routes/_authenticated/vpa/$id.tsx` (+ `vpa/index.tsx` pour la création).

- *Type d'intervention* : passer d'un input simple à un multi-select (tableau). Sérialisation : conserver la colonne texte existante (`intervention_prevue`) en joignant par `" ; "` ; pas de migration.
- Auto-remplissage à la création :
  - **N° VPA** : identifiant court dérivé de `id` (généré côté DB, déjà `uuid`) — affiché en lecture seule.
  - **Date VPA** : `now()` par défaut.
  - **Responsable** : `profiles.prenom + nom` de l'utilisateur connecté.
- **Supprimer le champ "Note"** de l'UI (conserver la colonne DB pour compat). Conserver "Commentaire".
- **Diagnostic depuis consultation** : à l'ouverture / création, si `consultation_id` fourni (query param ou lookup dernière consultation du patient), pré-remplir `diagnostic` avec `consultations.diagnostic_principal`.

## 4. Consultation — améliorations

Fichier : `src/routes/_authenticated/consultations/nouveau.tsx`.

Lorsqu'un patient est sélectionné et possède au moins une consultation antérieure ("ancien patient") :

- Pré-remplir (sans écraser une saisie existante) :
  - `date_premiere_consultation` ← `min(date_consultation)` des consultations antérieures
  - `date_survenue` ← valeur de la consultation antérieure la plus récente
  - `date_premier_soin` ← idem
- `date_consultation` : garder `today` par défaut (déjà le cas), champ modifiable.
- Encadré d'information au-dessus du formulaire :
  - **Nombre total de consultations** du patient dans le service (cliquable → `/patients/$id?tab=consultations`)
  - **Diagnostic principal** de la dernière consultation
  - **Statut de la dernière VPA** (si présente)

## 5. Devenir du patient

Fichier : `src/lib/medical.ts` (constante `DEVENIRS`) + `src/routes/_authenticated/patients/$id.tsx` (bloc devenir dans `InfosTab`).

- Ajouter aux options existantes : `rdv_suivi` ("Rendez-vous de suivi"), `etat_stable` ("État stable"), `hospitalise` ("Hospitalisé"). Les autres valeurs restent.
- Si `hospitalise` est enregistré : après le `save()`, naviguer vers `/hospitalisations/nouveau?patient_id=…&consultation_id=<dernière>&diagnostic=<...>&medecin=<user>&service=<...>`.
- `hospitalisations/nouveau.tsx` : lire ces query params et pré-remplir les champs correspondants (sans écraser les valeurs saisies par l'utilisateur).

## 6. Examens depuis le dossier patient

Couvert par l'onglet 1.3 : liste + consultation + création via `PrescriptionDialog`, tout est rattaché à `patient_id` (déjà lié en DB).

## 7. Règles d'auto-remplissage

Aucune migration ; l'auto-remplissage est cascadé via des helpers TS partagés :

- `src/lib/prefill.ts` (nouveau) : fonctions
  - `getLatestConsultation(patient_id)`
  - `getLatestValidatedVpa(patient_id)`
  - `getPatientContext(patient_id)` combiné
- Utilisé par : VPA nouveau, Programmation, Intervention nouveau, Hospitalisation nouveau.
- Règle : **ne jamais écraser** un champ déjà rempli par l'utilisateur (comparer à `""` / `null`).

## 8. Permissions

`src/lib/permissions.ts` : aucune modification structurelle. Vérification que la secrétaire a bien `programme.read/write` (déjà présent) et confirmation qu'aucun nouvel onglet du dossier patient n'expose de données interdites (les onglets VPA/Programme utilisent des `perm` gates sur `vpa.read` / `programme.read`).

## 9. Détails techniques

- Aucun changement de schéma DB nécessaire (toutes les colonnes utilisées existent : `vpa_requests`, `programmation_interventions`, `examens`, `consultations`, `hospitalisations`).
- Compteurs onglets : ajouter 2-3 requêtes `count/head:true` dans `reload()`. Impact perf négligeable.
- Les onglets VPA/Programme du dossier patient réutilisent les composants existants `vpa/index.tsx` (table) et `interventions/index.tsx > ProgrammeSection` extraits en composants réutilisables acceptant `patientId?` comme filtre.
- Impression programme opératoire : le PDF existant reçoit déjà une liste ; passer la liste filtrée par date sélectionnée.

## 10. Vérifications avant livraison

Scénarios à tester (build + navigation manuelle rapide) :
1. Création consultation nouveau + ancien patient (préremplissages).
2. Nouvelle VPA depuis dossier patient (patient + diagnostic + consultation liés).
3. Validation d'une VPA → apparition du patient dans les listes "Programmer / Nouvelle intervention".
4. Programmation opératoire : patient + VPA préremplis, diagnostic en haut, pas d'indication, type intervention libre.
5. Suppression d'une programmation : disparition immédiate dans toutes les listes.
6. Impression : uniquement la date sélectionnée.
7. Nouvel examen depuis dossier patient : prescripteur = user connecté, lié au patient.
8. Devenir = Hospitalisé → ouverture fiche hospitalisation pré-remplie.
9. Secrétaire : accès Programme opératoire OK, pas d'accès aux données médicales interdites.
10. Aucune régression sur les routes existantes (`/consultations`, `/vpa`, `/interventions`, `/hospitalisations`).
