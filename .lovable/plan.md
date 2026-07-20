
## Objectif

1. Simplifier l'issue de consultation : une seule option `Rendez-vous` au lieu de deux (« Rendez-vous au besoin » + « Rendez-vous de suivi »).
2. Quand l'utilisateur choisit `Rendez-vous`, ouvrir un popup pour préciser le **motif** : Suivi, Programmation, ou Au besoin.
3. Pour **Suivi** et **Programmation**, ouvrir la fixation du RDV (date, heure) avec affichage du nombre de RDV **disponibles** et **restants** pour le jour choisi. Pour **Au besoin**, aucun RDV n'est fixé.
4. Ajouter un **filtre par motif** dans la liste des rendez-vous du tableau de bord.

## Changements

### Base de données (migration)
- Ajouter colonne `sous_motif` (text nullable, CHECK IN `'suivi','programmation','au_besoin'`) sur `rendez_vous`.
- Index sur `sous_motif` pour le filtre.

### `src/routes/_authenticated/consultations/nouveau.tsx`
- Remplacer les deux options `termine` (Rendez-vous au besoin) et `rdv_suivi` (Rendez-vous de suivi) par **une seule** option `rdv` libellée « Rendez-vous ».
- À la sélection de `rdv`, ouvrir un petit dialogue « Motif du rendez-vous » avec 3 choix : Suivi / Programmation / Au besoin.
  - `Au besoin` → ferme le dialogue, statut consultation = `termine`, aucun RDV créé.
  - `Suivi` / `Programmation` → ouvre `RendezVousDialog` pré-rempli (type=consultation, sous_motif choisi), statut consultation = `termine`.
- La sauvegarde de la consultation reste indépendante ; le RDV est créé via le dialogue existant.

### `src/components/RendezVousDialog.tsx`
- Accepter une prop `sousMotif?: 'suivi'|'programmation'|'au_besoin'` et l'enregistrer en base.
- Sous la date choisie, afficher trois compteurs pour les RDV consultation du jour :
  - **Capacité** : `CAP` (30)
  - **Disponibles pris** : `dayCount`
  - **Restants** : `CAP - dayCount`
- Conserver le mécanisme de forçage existant.

### Liste des rendez-vous (`src/routes/_authenticated/dashboard.tsx`)
- Ajouter un `Select` de filtre « Motif » à côté des filtres existants (type / dates) : Tous, Suivi, Programmation, Au besoin.
- Appliquer le filtre à la requête `rendez_vous` (`.eq('sous_motif', …)` quand une valeur est choisie).

## Impact hors scope
Aucune modification des exports, tickets PDF, ou logique métier existante des consultations/hospitalisations. Les anciens RDV sans `sous_motif` restent visibles avec la valeur « — » dans la colonne motif.
