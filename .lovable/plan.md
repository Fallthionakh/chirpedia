## Objectif

1. Rendre le choix de **l'issue de la consultation** obligatoire.
2. Si **Arrivé décédé** est sélectionné, ouvrir un popup pour renseigner **date + heure + motif du décès**.

## Changements

### Base de données (migration)
Ajouter à `consultations` :
- `date_deces date`
- `heure_deces time`
- `motif_deces text`

### `src/routes/_authenticated/consultations/nouveau.tsx`
- Champ `statut` : valeur initiale `""` avec `<option value="" disabled>Choisir…</option>`. En mode édition, garder la valeur existante.
- Blocage de la sauvegarde tant que `statut` est vide (toast + bouton désactivé).
- Sélection **Arrivé décédé** → ouvrir un `Dialog` « Circonstances du décès » avec champs date (défaut = jour), heure, motif (tous obligatoires). À la validation, mémoriser les valeurs dans le state ; à l'annulation, remettre `statut` à `""`.
- Dans `doSave()`, inclure `date_deces / heure_deces / motif_deces` dans le payload quand `statut = 'arrive_decede'`.

## Impact hors scope
Aucune autre modification (RDV, hospitalisation, rapports, dossier patient).
