## Modifications dans `src/routes/_authenticated/lits/index.tsx`

1. **Filtrage strict des hospitalisations** : ajouter `.not("lit", "is", null).not("service", "is", null)` sur la requête `hospitalisations` (ligne 33) pour n'afficher dans la section "Patients actuellement hospitalisés" et dans les cartes que ceux avec un lit réellement attribué.

2. **Durée de séjour** : ajouter un utilitaire local `dureeSejour(dateEntree)` qui calcule le nombre de jours écoulés depuis l'entrée (`Math.max(1, Math.floor((now - entree) / 86400000))`) et retourne une chaîne type `3 j` (ou `1 j` le jour même).

3. **Affichage dans les cartes de lit** (bloc `o && o.patient`, autour de la ligne 190) : compléter la ligne actuelle en :
   - Ligne 1 : nom du patient (inchangé)
   - Ligne 2 : `N° dossier · entré le {date}`
   - Ligne 3 (nouvelle) : badge discret `Séjour : {durée}` en `text-[11px]` avec fond `bg-muted/50` ou couleur d'accent selon la durée (>7j en warning).

4. **Colonne "Durée" dans le tableau** "Patients actuellement hospitalisés" : ajouter un `<th>Durée</th>` après "Entrée" et un `<td>` correspondant affichant la durée calculée.

Aucun changement de schéma ni de logique métier — uniquement affichage et filtre de requête.
