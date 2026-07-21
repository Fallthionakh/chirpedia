## Objectif
Rendre l'affichage des données rapide et fluide sur : Tableau de bord/Agenda, listes principales, Dossier patient, Rapports — via **cache navigation** + **pagination serveur** + **optimisations SQL**.

## Phase 1 — Fondations cache (navigation instantanée)

1. **QueryClient global** : passer `staleTime` par défaut à 30s et `gcTime` à 5min pour éviter les rechargements inutiles au retour sur une page.
2. **Prefetch au survol** : activer `preload: "intent"` sur les `<Link>` des listes principales (patients, consultations, hospi, VPA, interventions).
3. **Placeholders / skeletons** : afficher immédiatement la structure des tables pendant le fetch (au lieu d'un écran vide) pour la fluidité perçue.
4. **Migration `useEffect + fetch` → `useSuspenseQuery`** sur les pages qui n'y sont pas encore (dossier patient onglets, rapports).

## Phase 2 — Pagination serveur

Pages listes concernées : **Patients, Consultations, Hospitalisations, Observations, Interventions, VPA, RDV**.

- Passer de « charger tout » à `range()` Supabase par pages de **50 lignes**.
- Barre de pagination bas de tableau (Précédent / Suivant + compteur `X–Y / N`).
- La recherche SmartSearch et les filtres sont envoyés côté serveur (via `.ilike`, `.in`, `.gte/.lte`) pour rester cohérents avec la pagination.
- Tri par défaut serveur (`created_at desc`) — le tri par pertinence SmartSearch reste actif quand une requête est saisie (recherche = fenêtre plus large, ex. 500 lignes puis scoring).

## Phase 3 — Optimisations SQL

- Index manquants sur colonnes filtrées/triées les plus utilisées :
  - `patients(nom, prenom)`, `patients(telephone_parent)`, `patients(telephone_urgence)`
  - `consultations(patient_id, created_at desc)`, `consultations(statut)`
  - `hospitalisations(patient_id, statut, type_sejour)`, `hospitalisations(pending_admission)`
  - `interventions(patient_id, created_at desc)`, `programmation_interventions(date_prevue)`
  - `vpa_requests(patient_id, statut, decision)`
  - `rendez_vous(date, heure)`, `rendez_vous(patient_id)`
- Vue matérialisée légère pour le **Tableau de bord** (compteurs, moyennes j/s/m/a) rafraîchie côté client 1×/min, ou requêtes agrégées avec `count(*) FILTER (…)` en un seul aller-retour au lieu de N requêtes.

## Phase 4 — Rapports

- Requêtes agrégées côté serveur (1 requête SQL renvoyant tous les compteurs par groupe pathologique) au lieu de calculs JS sur listes entières.
- `staleTime` 2 min sur les rapports (données peu mouvantes).
- Drill-down (clic sur un chiffre) : requête ciblée à la demande, plus rapide qu'un pré-chargement global.

## Phase 5 — Dossier patient & Agenda

- Onglets du dossier patient : chargement **lazy** (une requête par onglet la première fois, gardée en cache).
- Agenda : ne charger que la fenêtre visible (jour/semaine/mois affiché) au lieu de tous les RDV.

## Détails techniques
- Migrations SQL avec `CREATE INDEX IF NOT EXISTS`.
- Hook générique `usePaginatedQuery({ table, filters, search, page })` factorisé pour éviter la duplication.
- Compatibilité totale avec **SmartSearch** et **corbeille** (filtre `deleted_at IS NULL` conservé).
- Rôles/permissions RLS inchangés.

## Ordre de livraison
1. QueryClient + prefetch + skeletons (gain immédiat perçu).
2. Index SQL (gain immédiat sur toutes les requêtes existantes).
3. Pagination serveur module par module : Patients → Consultations → Hospi/Observations → VPA → Interventions → RDV.
4. Rapports agrégés.
5. Agenda fenêtré + dossier patient lazy.

Chaque étape reste testable indépendamment.