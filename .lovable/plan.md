## Objectif

Après toute validation (création ou mise à jour) d'un enregistrement, rediriger l'utilisateur vers la **page de synthèse / liste correspondante** au lieu de rester sur le formulaire ou d'aller vers une page de détail.

## Comportement cible

| Action | Redirection après succès |
|---|---|
| Enregistrer/MAJ consultation | `/consultations` |
| Enregistrer/MAJ hospitalisation | `/hospitalisations` |
| Enregistrer/MAJ mise en observation | `/observations` |
| Enregistrer/MAJ rendez-vous | `/rendez-vous` |
| Enregistrer/MAJ VPA (demande, fiche, décision) | `/vpa` |
| Enregistrer/MAJ intervention / programme opératoire | `/programme-operatoire` (ou `/interventions` selon origine) |
| Enregistrer/MAJ patient | `/patients` |
| Enregistrer/MAJ lit | `/lits` |
| Enregistrer/MAJ utilisateur | `/admin/utilisateurs` |

Le toast de confirmation reste affiché ; la redirection est immédiate après succès du mutate.

## Portée technique

Passer en revue tous les formulaires de création/édition et harmoniser le `onSuccess` :

- `src/routes/_authenticated/consultations/nouveau.tsx`, `.../$id.tsx`
- `src/routes/_authenticated/hospitalisations/nouveau.tsx`, `.../$id.tsx`
- `src/routes/_authenticated/observations/*`
- `src/routes/_authenticated/rendez-vous/*` + dialogues (`ProgrammerDialog`, RDV VPA, RDV consultation)
- `src/routes/_authenticated/vpa/*` (demande, fiche `$id.tsx`, décision, traitement)
- `src/routes/_authenticated/interventions/*`, programme opératoire (y compris mode Express)
- `src/routes/_authenticated/patients/nouveau.tsx`, `.../$id.tsx`
- `src/routes/_authenticated/lits/*`
- `src/routes/_authenticated/admin/utilisateurs/*`

Pour chaque fichier :
1. Localiser le handler `onSubmit` / `mutation.onSuccess`.
2. Remplacer toute navigation vers `/dossier/:id`, `same page`, ou `stay` par `navigate({ to: '<liste correspondante>' })`.
3. Invalider les queries de la liste cible (`queryClient.invalidateQueries`) pour que la nouvelle ligne apparaisse immédiatement en tête.
4. Conserver les toasts existants.

## Exception (à confirmer)

Le flux actuel « après enregistrement d'une consultation → ouvrir le dossier patient » avait été demandé précédemment. Cette nouvelle règle **remplace** ce comportement : après enregistrement, on ouvre la **liste des consultations**, plus le dossier patient.

## Vérification

- Créer une consultation → arrive sur `/consultations`, la nouvelle ligne est en haut.
- Modifier une hospitalisation → retour sur `/hospitalisations`.
- Fixer un RDV depuis VPA → retour sur `/vpa` (car origine VPA) — ou `/rendez-vous` ? À trancher.

## Questions ouvertes

1. Quand la validation est déclenchée depuis un **dialogue** ouvert sur une autre page (ex. `ProgrammerDialog` ouvert depuis `/vpa`), doit-on :
   - (a) rester sur la page d'origine et juste rafraîchir, ou
   - (b) toujours rediriger vers la liste dédiée (ex. `/rendez-vous`) ?
2. Confirmer qu'on abandonne l'ouverture automatique du dossier patient après consultation.