## Objectif

Dans la page **Gestion des lits**, ajouter deux actions manquantes sur les lits occupés :
1. **Changer de lit** — transférer un patient hospitalisé vers un autre lit libre.
2. **Modifier les informations du lit** — accessible même quand le lit est occupé (aujourd'hui, l'édition existe mais n'est visible qu'au survol des cartes et un peu masquée sur les lits occupés).

## Changements UI (`src/routes/_authenticated/lits/index.tsx`)

### Carte de lit (grille par service)
- Rendre les boutons d'action **toujours visibles** sur les lits occupés (retirer `opacity-0 group-hover:opacity-100` pour les lits occupés) afin d'accéder à « Modifier » sans avoir à survoler.
- Ajouter une icône **« Changer de lit »** (`ArrowRightLeft`) visible uniquement sur les lits occupés, à côté de Modifier / Power / Supprimer.

### Dialogue « Voir les infos de l'hospitalisation » (`HospInfoDialog`)
- Ajouter deux boutons en bas :
  - **Modifier le lit** → ouvre `BedDialog` sur le lit courant.
  - **Changer de lit** → ouvre un nouveau `TransferBedDialog`.

### Nouveau composant `TransferBedDialog`
- Reçoit : `hospitalisation` (id, patient, service actuel, lit actuel).
- Affiche :
  - Bandeau récapitulatif : Patient · Service actuel · Lit actuel.
  - Sélecteur **Service cible** (liste des services existants).
  - Sélecteur **Lit cible** (uniquement lits `actif` non occupés du service choisi, en excluant le lit courant de la liste occupée).
  - Champ **Motif du transfert** (optionnel, texte libre).
- Action « Transférer » :
  - `UPDATE hospitalisations SET service = ?, lit = ? WHERE id = ?`.
  - Journalisation via `log_audit('bed_transfer', 'hospitalisations', <id>, { from_service, from_lit, to_service, to_lit, motif })`.
  - Toast succès + fermeture + reload de la page.
- Réutilise la logique de `BedPicker` (filtrer lits occupés) via une requête ciblée sur `beds` + `hospitalisations`.

## Aucun changement de schéma
Les colonnes `service` et `lit` existent déjà sur `hospitalisations`. Aucune migration nécessaire. La fonction `log_audit` existe déjà.

## Fichiers modifiés
- `src/routes/_authenticated/lits/index.tsx` — ajout du bouton « Changer de lit », toujours-visible sur lits occupés, nouveau `TransferBedDialog`, boutons dans `HospInfoDialog`.

Rien d'autre à toucher.