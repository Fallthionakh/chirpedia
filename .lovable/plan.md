
## Objectif
Enrichir le tableau de bord avec des statistiques temporelles, ajouter un compteur filtré dans la liste des patients, et retravailler l'agenda (taille, typographie, vues jour/semaine/mois).

## 1. Tableau de bord (`src/routes/_authenticated/dashboard.tsx`)

Ajouter une carte "Activité d'enregistrement" :
- **Premier enregistrement** : `MIN(date_enregistrement)` sur `patients`.
- **Dernier enregistrement** : `MAX(date_enregistrement)` sur `patients`.
- **Moyennes** calculées côté client à partir du total patients et de l'intervalle entre première et dernière date :
  - par jour = total / nb_jours
  - par semaine = moyenne_jour × 7
  - par mois = moyenne_jour × 30.44
  - par année = moyenne_jour × 365.25
- Affichage en 4 tuiles compactes avec typographie renforcée (chiffres en `text-2xl font-semibold`).

## 2. Liste des patients (`src/routes/_authenticated/patients/index.tsx`)

- Détecter si un filtre est actif (sexe, tranche d'âge, intervalle de dates, recherche).
- Afficher un badge en haut de la liste : `X patient(s) correspondant(s)` (dynamique selon le résultat filtré) et `sur Y au total`.
- Si aucun filtre : afficher uniquement le total.
- Badge stylisé (`rounded-full border bg-primary/10 text-primary px-3 py-1 text-sm font-medium`).

## 3. Agenda (`src/routes/_authenticated/dashboard.tsx` — bloc agenda)

### Dimensions
- Réduire la hauteur des cellules (mois : `min-h-[64px]` au lieu de `min-h-[92px]`).
- Réduire la largeur maximale du bloc agenda (`max-w-3xl` en desktop).

### Typographie
- **Numéro de jour** : `text-base font-semibold` (au lieu de `text-xs`).
- **Nombre de RDV attendu** et **nombre de RDV fixé** : `text-sm font-bold` avec code couleur conservé.
- Légende compacte au-dessus.

### Vues Jour / Semaine / Mois
- Ajouter un sélecteur segmenté `Jour | Semaine | Mois` (state local `agendaView`).
- **Mois** : grille actuelle (6×7).
- **Semaine** : ligne de 7 jours (lundi → dimanche) contenant la date sélectionnée, avec compteurs attendu/fixé plus grands.
- **Jour** : carte unique avec date choisie, liste inline des RDV du jour (heure + patient) et compteurs.
- Navigation `<` `>` adaptée : recule/avance d'un jour, d'une semaine, ou d'un mois selon la vue.

## Détails techniques
- Requêtes Supabase groupées via `useQuery` existant : ajouter un `queryKey: ["patients-activity"]` retournant `min/max/count`.
- Vue semaine/jour : filtrer les RDV déjà chargés (`rendez_vous` du mois) par plage locale — pas de nouvelle requête.
- Aucune migration nécessaire.

## Hors périmètre
- Pas de modification des données ni des politiques RLS.
- Pas de refonte visuelle globale du dashboard.
