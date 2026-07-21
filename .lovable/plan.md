# Mode "Express" dans Programme opératoire

Ajouter, à côté du bouton **Programmer**, un bouton **Express** permettant (notamment à la secrétaire) d'ajouter rapidement une entrée au programme opératoire sans exiger de VPA validée.

## 1. Base de données

Migration sur `programmation_interventions` :
- Étendre le CHECK de la colonne `statut` pour accepter `"refuse"` (en plus de `programme / reporte / annule / realise`).
- Ajouter une colonne `express boolean not null default false` pour marquer les entrées créées via ce flux.
- Aucun autre changement — on réutilise les colonnes existantes : `patient_id`, `date_prevue`, `heure_prevue`, `diagnostic`, `indication`, `commentaire` (= observation), `numero_vpa` (converti en texte libre côté UI mais stocké dans la colonne existante — voir Techniques), `statut`.

## 2. Nouveau dialogue `ProgrammerExpressDialog`

Fichier : `src/routes/_authenticated/interventions/index.tsx` (nouveau composant local).

Champs :
- **Patient** : `PatientPicker` en mode "any" (tous les patients, pas seulement VPA validée). Si absent → bouton "+ Nouveau patient" ouvrant `PatientForm` inline (même pattern que dans `consultations/nouveau.tsx`).
  - Prénom, nom et âge s'affichent automatiquement (lecture seule) une fois le patient sélectionné.
- **Diagnostic** : réutilise `DiagnosticsPicker` en mode simple (une seule pathologie) — permet la sélection dans la liste + ajout d'une nouvelle pathologie (avec groupe), exactement comme dans la consultation.
- **N° VPA** : champ texte libre (saisie libre demandée — pas de lien avec `vpa_requests`).
- **Statut** : sélecteur `Opéré` / `Refusé` (mappés en base sur `realise` / `refuse`).
- **Indication** : textarea libre.
- **Observation** : textarea libre (→ colonne `commentaire`).
- **Date** / **Heure** : par défaut aujourd'hui / vide.

Type d'intervention est masqué : rempli automatiquement avec `"Express"` en base pour respecter le NOT NULL existant.

## 3. Liste programme opératoire

Dans `ProgrammeSection` :
- Ajouter le statut `refuse` dans le filtre et dans `StatutBadge` (couleur destructive).
- Les colonnes demandées (Date, Heure, Statut, Patient, Âge, VPA, Diagnostic, Indication, Observation) existent déjà — vérifier que la colonne "N° VPA" affiche le champ texte libre lorsque présent (adapter l'affichage pour prendre `numero_vpa` en tant que texte si `express = true`).
- Marquer visuellement les lignes express avec un petit badge "Express" à côté du type.

## 4. Impression / Export PDF

Le PDF en masse et individuel existant (`pdfMass`, `pdfIndividuel`) couvre déjà toutes les colonnes demandées. Ajouter la colonne **Heure** dans `pdfMass` (actuellement absente) et adapter la colonne "N° VPA" pour afficher la valeur texte libre.

## 5. Points techniques

- `numero_vpa` est aujourd'hui `int`. Pour accepter la saisie libre demandée, ajouter une nouvelle colonne `numero_vpa_texte text` utilisée uniquement pour les entrées express (les entrées normales continuent d'utiliser `numero_vpa` numérique auto-attribué par la VPA validée). Affichage : priorité au texte s'il est renseigné.
- Le bouton **Programmer** existant (avec exigence VPA validée) reste inchangé — le mode Express est un flux distinct.
- Réutilisation maximale : `PatientPicker`, `PatientForm`, `DiagnosticsPicker`, `SearchField`.

## Fichiers touchés

- Migration SQL (nouvelle) : colonnes `express`, `numero_vpa_texte`, extension du CHECK statut.
- `src/routes/_authenticated/interventions/index.tsx` : bouton **Express**, nouveau `ProgrammerExpressDialog`, colonne VPA adaptée, badge "Refusé", badge "Express", PDF avec colonne Heure.
