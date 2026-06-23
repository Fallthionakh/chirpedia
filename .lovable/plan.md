# Plan : Affichage automatique du dépassement

Le calcul de statut est déjà câblé dans `src/components/SurveillanceTraitements.tsx` (`deriveStatus` + rafraîchissement toutes les minutes via `setInterval`). Il manque l'affichage du dépassement.

## Modifications

### `src/components/SurveillanceTraitements.tsx`
1. Ajouter un util `formatDelta(ms)` qui produit :
   - `"5 mn"` si < 60 min
   - `"2 h 15 mn"` si < 24 h
   - `"3 j 4 h"` au-delà
2. Affiner `deriveStatus` pour retourner aussi `{status, delta}` :
   - `fait` → delta = différence entre `done_at` et `scheduled_at` (en avance / en retard d'exécution).
   - `a_faire` → delta = temps restant avant échéance (`scheduled_at - now`), si futur.
   - `en_retard` → delta = `now - scheduled_at` (dépassement).
3. Modifier la cellule **Statut** pour afficher sous le badge un petit texte gris :
   - À faire : `dans 1 h 20 mn` (ou `maintenant` si ≤ 0).
   - En retard : `dépassement : 2 h 15 mn` en rouge.
   - Fait : `effectué à H:MM (retard 30 mn)` ou `(à l'heure)`.
4. Recalcul automatique : déjà assuré par le `setInterval(60s)` existant — pas de changement.

## Hors périmètre
- Pas de notification push.
- Pas de changement de schéma DB.
