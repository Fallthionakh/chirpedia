## Objectif

Empêcher les doublons "en cours" pour un même patient dans Consultations et Hospitalisations, et signaler visuellement les doublons déjà présents avec action manuelle.

## Règles retenues

- **Consultation en cours** : `deleted_at IS NULL` ET `statut IN ('en_cours','hospitalise')` (tout sauf `termine` / `arrive_decede`).
- **Hospitalisation en cours** : `deleted_at IS NULL` ET `date_sortie IS NULL` ET `hospitalization_status <> 'cloturee'`.

## 1. Blocage à la création

### `src/routes/_authenticated/consultations/nouveau.tsx`
- Après sélection du patient (nouvelle consultation seulement, pas édition), interroger `consultations` sur les critères "en cours" pour ce patient.
- Si une consultation en cours existe :
  - Afficher une **bannière rouge** en haut du formulaire : « Une consultation est déjà en cours pour ce patient (le JJ/MM/AAAA — motif). »
  - Bouton **« Ouvrir la consultation existante »** → `/consultations/$id`.
  - Désactiver le bouton **Enregistrer** + garde-fou dans `save()` avec `toast.error`.

### `src/routes/_authenticated/hospitalisations/nouveau.tsx`
- Le picker exclut déjà les patients hospitalisés (`hospitalizedIds`). Renforcer :
  - Lorsqu'un patient est pré-rempli via `?patient_id=...` et se trouve dans `hospitalizedIds` (hors édition), afficher une bannière rouge similaire avec lien vers l'hospitalisation en cours et bouton Enregistrer désactivé.
  - Garde-fou serveur côté `doSave` : re-check avant insert.

## 2. Signalement visuel des doublons existants

### Liste des consultations (`consultations/index.tsx`)
- Calculer côté client, à partir de la page chargée, un `Set<patient_id>` des patients ayant ≥ 2 consultations "en cours".
- Sur chaque ligne concernée : badge orange **« Doublon »** à côté du statut.
- Bouton discret **« Clôturer »** sur la ligne (visible aux profils autorisés) qui ouvre un mini-dialog demandant de choisir un statut final (`termine` / `arrive_decede`) et un motif court, puis met à jour la ligne.

### Liste des hospitalisations (`hospitalisations/index.tsx`)
- Même approche : détecter les patients avec ≥ 2 hospitalisations ouvertes.
- Badge **« Doublon »** + bouton **« Clôturer »** qui pré-remplit la date de sortie du jour, `hospitalization_status = 'cloturee'`, et demande un motif.

## 3. Notes techniques

- Toutes les requêtes existantes de listes gardent leurs filtres actuels ; on ajoute uniquement une passe de dérivation côté client.
- Aucune migration SQL nécessaire (les colonnes `statut`, `hospitalization_status`, `date_sortie`, `deleted_at` existent déjà).
- Aucun changement de RLS ni de rôle : le bouton « Clôturer » respecte les permissions déjà en place (masqué pour la secrétaire, comme les autres actions d'édition consultation/hospitalisation).
- Pas de régression sur l'édition existante (les gardes s'appliquent uniquement en création).

## Fichiers modifiés

- `src/routes/_authenticated/consultations/nouveau.tsx`
- `src/routes/_authenticated/consultations/index.tsx`
- `src/routes/_authenticated/hospitalisations/nouveau.tsx`
- `src/routes/_authenticated/hospitalisations/index.tsx`
