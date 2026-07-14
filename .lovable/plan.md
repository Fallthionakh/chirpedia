# Tableau de bord — Gestion avancée des rendez-vous

## 1. Limite quotidienne de 30 RDV avec forçage

Dans `src/routes/_authenticated/dashboard.tsx` (formulaire `NouveauRdv` + création rapide via `DialogJour`) :
- Avant `INSERT` dans `rendez_vous`, compter les RDV actifs (statut ≠ `annule`) du jour visé.
- Si `count >= 30` : afficher un `AlertDialog` de confirmation « La limite de 30 rendez-vous pour ce jour est atteinte (X actuellement). Voulez-vous quand même ajouter ce rendez-vous ? » avec boutons **Annuler** / **Forcer l'ajout**.
- Le forçage passe un flag local (pas de blocage DB), l'insertion se poursuit normalement.

## 2. Aperçu chiffré dans la grille de l'agenda

Chaque cellule du calendrier affiche deux pastilles :
- **Vert** : nombre de RDV fixés du jour (déjà présent en bleu → repassage en vert).
- **Restant** : `30 - fixés`, couleur dynamique :
  - `bleu` : fixés entre 0 et 20 (restant ≥ 10)
  - `jaune` : fixés entre 21 et 30 (restant entre 0 et 9)
  - `rouge` : fixés > 30 (dépassement / forcé)

Layout compact : deux mini-badges en bas de la case (fixés | restants).

## 3. Liste des rendez-vous sous l'agenda

Nouveau bloc en bas de la page dashboard :
- Filtre période : Jour / Semaine / Mois (défaut = mois affiché).
- Recherche libre (patient, motif).
- Tableau avec colonnes : ☐ (case cochable), Date, Heure, Patient, N° dossier, Type, Motif, Statut (badge).
- Bouton par ligne : **Exporter PDF** (ticket individuel via `telechargerTicketRdv`), **Annuler**, **Reprogrammer** (popup date).
- Barre d'actions groupées (visible quand ≥ 1 sélectionné) :
  - **Exporter la sélection** (planche tickets via `telechargerPlancheTickets`)
  - **Annuler la sélection** (update statut = `annule` en masse, avec confirmation)
  - **Reprogrammer la sélection** (dialog : nouvelle date unique appliquée à tous les sélectionnés, statut = `reporte`)
- Case « tout sélectionner » dans l'en-tête.

## 4. Détails techniques

- Fichier modifié : `src/routes/_authenticated/dashboard.tsx` uniquement (frontend).
- Réutilisation : `RendezVousDialog`, `rdv-ticket-pdf.ts`, `AlertDialog` shadcn.
- Aucune migration SQL ; la limite de 30 est une règle UX, pas une contrainte DB (pour permettre le forçage sans erreur RLS).
- Rafraîchissement via l'état `reload` déjà en place.

## 5. Comportements confirmés
- Un RDV `annule` ne compte pas dans les 30.
- Un RDV `reporte` sur une autre date : compte pour la nouvelle date uniquement.
- Compteurs recalculés à chaque changement de mois / création / annulation / reprogrammation.
