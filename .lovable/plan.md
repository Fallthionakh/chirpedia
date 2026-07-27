## Objectif

Exclure les patients supprimés (soft delete) du comptage des rapports.

## Constat

- **Rapport consultations** (`rapport_consultations` RPC) : filtre déjà `c.deleted_at IS NULL` et `p.deleted_at IS NULL`. OK.
- **Rapport hospitalisations / mises en observation** (`src/routes/_authenticated/rapports/hospitalisations.tsx`) : filtre seulement `hospitalisations.deleted_at IS NULL`. Un patient soft-deleted dont l'hospitalisation n'a pas été effacée par le cascade (données antérieures au trigger, ou hospitalisation non touchée) reste compté.

## Changement

Dans `src/routes/_authenticated/rapports/hospitalisations.tsx`, ajouter un filtre sur le patient joint :

```ts
.select("..., patients!inner(id, prenom, nom, numero_dossier, date_naissance, sexe, tranche_age, deleted_at)")
.is("deleted_at", null)
.is("patients.deleted_at", null)
```

Le `!inner` garantit que les lignes dont le patient est supprimé sont exclues du résultat (et donc du comptage), et non simplement affichées avec `patients = null`.

Aucun autre rapport n'est concerné.
