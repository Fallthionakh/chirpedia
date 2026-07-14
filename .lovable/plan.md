## Objectif

Simplifier les statuts d'affichage de la liste Visites pré-anesthésiques et permettre la création d'un RDV VPA soit pour une demande existante, soit directement pour un patient (créant alors la demande + le RDV en une étape).

## Changements — `src/routes/_authenticated/vpa/index.tsx`

### 1. Nouveau mapping des statuts affichés

Remplacer `DISPLAY_STATUS` et `computeDisplayStatus` par :

- **En attente** — demande VPA créée, sans RDV fixé (ex-`programme`)
- **Programmé** — RDV VPA fixé, décision non prise (ex-`en_attente` + ex-`echeance` fusionnés)
- **VPA en cours** — conservé (réalisation en cours)
- **VPA validée** / **VPA non validée** / **VPA reportée** / **Annulée** — conservés
- Suppression du statut « Échéance arrivée »

Ordre des chips filtres : Tous, En attente, Programmé, VPA en cours, VPA validée, VPA non validée, VPA reportée, Annulée.

### 2. Conservation intégrale

- Filtres de période (Toutes / Aujourd'hui / Cette semaine / Personnalisé)
- Onglet « Tous » avec compteur
- Recherche multicritères
- Bouton Urgence, bouton Ouvrir, ligne cliquable
- Clic sur ligne « En attente » → dialogue de fixation du RDV
- Clic sur autres statuts → ouvre la demande

### 3. Bouton « Créer un rendez-vous VPA » (en haut) — étendu

Le dialogue picker actuel liste les demandes sans RDV. On le transforme en dialogue à deux modes :

- **Onglet « Demande existante »** — comportement actuel : liste `sansRdv`, clic → ouvre `RdvDialog`.
- **Onglet « Nouveau patient (sans demande) »** — champ de recherche patient (réutiliser `PatientPicker`) + champ intervention prévue (optionnel) + niveau d'urgence. Bouton « Continuer » → crée d'abord une ligne `vpa_requests` minimale (patient_id, intervention_prevue, statut par défaut, chirurgien = utilisateur courant si applicable, sinon null) puis ouvre immédiatement `RdvDialog` sur la ligne créée. À l'enregistrement du RDV, la demande passe en « Programmé ».

Blocage doublon : si le patient sélectionné a déjà une demande active (statut ∉ {validee, non_validee, annulee}), afficher un message et proposer d'ouvrir la demande existante à la place — cohérent avec la règle existante « pas de VPA double par patient ».

### 4. Nettoyage

- Retirer la clé `echeance` du mapping et sa gestion.
- Mettre à jour les libellés des filtres et badges.

## Fichiers modifiés

- `src/routes/_authenticated/vpa/index.tsx` — refonte statuts + dialogue picker à deux onglets.

Aucune migration SQL, aucun changement de schéma. La logique statut vit côté client (dérivée depuis `vpa_requests`).
