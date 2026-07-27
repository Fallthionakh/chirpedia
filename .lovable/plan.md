## Diagnostic

La consultation manquante (TEST ISSU CS, 27/07/2026) **est bien retournée** par la fonction serveur `rapport_consultations` (vérifié en base). Elle n'apparaît pas dans le rapport à l'écran à cause d'un **cache client** : les rapports utilisent `staleTime: 60s` avec `placeholderData` et ne rafraîchissent pas lorsqu'on revient sur la page après un nouvel enregistrement.

Concernant la suppression : les filtres SQL sont **déjà** en place et rétroactifs sur les trois rapports :
- Consultations (RPC `rapport_consultations`) : filtre `c.deleted_at IS NULL` et `p.deleted_at IS NULL`.
- Hospitalisations / Mises en observation : filtre `.is("deleted_at", null)` + `.is("patients.deleted_at", null)`.

Un enregistrement supprimé (soft delete) disparaît donc immédiatement des rapports au prochain chargement. Aucun changement fonctionnel de l'application n'est requis, seulement la fraîcheur d'affichage.

## Changements

### 1) Rapport consultations — `src/routes/_authenticated/rapports/consultations.tsx`
- Réduire `staleTime` à 0 et activer `refetchOnMount: "always"` + `refetchOnWindowFocus: true` pour que chaque ouverture/retour sur l'onglet récupère les données à jour.

### 2) Rapport hospitalisations / observations — `src/routes/_authenticated/rapports/hospitalisations.tsx`
- Le composant charge via `useEffect` mais ne recharge pas au retour sur la page ni au focus fenêtre.
- Ajouter un rechargement au focus (`window` `focus` + `visibilitychange`) pour refléter les créations/suppressions récentes sans intervention manuelle.

### 3) Invalidation automatique après création/suppression
- Après un enregistrement de consultation, hospitalisation ou mise en observation (et après un soft delete via `useSoftDelete`), invalider les clés de requête des rapports (`["rapport-consultations"]`, plus recharger à l'entrée pour les rapports hospi/observation grâce au point 2).
- Emplacements à toucher : hooks de création/mise à jour existants dans `consultations/nouveau.tsx`, `consultations/$id.tsx`, `hospitalisations/nouveau.tsx`, `hospitalisations/$id.tsx`, et le hook `useSoftDelete`.

## Notes techniques
- Aucune migration nécessaire : les règles de comptage et la rétroactivité sont déjà garanties côté SQL.
- Aucun changement UI/UX visible ; uniquement rafraîchissement transparent.
