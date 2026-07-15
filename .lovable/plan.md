## Objectif
Ajouter dans la page **Consultations** des compteurs cliquables (En cours / Clôturées) et permettre la modification et la clôture, à la fois individuellement et en masse.

## Changements dans `src/routes/_authenticated/consultations/index.tsx`

### 1. Bandeau de statistiques
Deux cartes en haut de la liste :
- **En cours** — nombre de consultations avec `derived === "en_cours"`.
- **Clôturées** — nombre de consultations avec `derived === "termine"` (les statuts « suivi » et « hospitalisé » restent comptés à part visuellement mais ne sont pas dans ces deux compteurs principaux).

Clic sur un chiffre → applique le filtre statut correspondant (`en_cours` ou `termine`) et scroll vers le tableau. La liste filtrée = « patients concernés ».

### 2. Sélection multiple dans le tableau
- Colonne checkbox à gauche (header = select-all des lignes visibles).
- État `selected: Set<string>` des IDs cochés.
- Barre d'actions groupées qui apparaît quand `selected.size > 0` :
  - Compteur « X sélectionnée(s) ».
  - Bouton **Clôturer la sélection** (update `statut = 'termine'` en masse, confirmation).
  - Bouton **Désélectionner**.
- Masquer les actions groupées pour le rôle secrétaire (déjà géré via `useIsSecretaire`).

### 3. Actions individuelles
Déjà présentes : Modifier (crayon) et Clôturer (bouton orange pour doublons). 
- Étendre le bouton **Clôturer** à **toute consultation `en_cours`** (pas seulement les doublons), sous forme d'icône discrète à côté du crayon.
- Confirmation avant clôture (déjà en place).

### 4. Rafraîchissement
Après clôture (individuelle ou en masse) : mise à jour locale de l'état `items` + invalidation du `listCache` pour rester cohérent au retour sur la page.

## Notes techniques
- Aucune migration SQL, ni changement de RLS : la table `consultations` accepte déjà l'update `statut` par les rôles cliniques.
- Réutiliser les composants/patterns existants (badges, boutons Tailwind) — pas de nouvelle dépendance.
- Les compteurs se basent sur `items` déjà enrichi (donc respectent les filtres actifs : date, motif, diagnostic, recherche). Un petit texte « sur la période/filtre courant » sous les cartes clarifie.
