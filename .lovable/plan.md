## Objectif
Empêcher le chirurgien d'émettre une nouvelle demande de VPA pour un patient qui a déjà une demande en cours (statut différent de `validee`, `non_validee`, `reportee` ou `annulee`).

## Règle métier
Une demande VPA est considérée **active** (bloquante) si son `statut` est l'un de :
- `rdv_non_fixe`
- `rdv_fixe`
- `vpa_en_cours`

Statuts non bloquants (autorisent une nouvelle demande) :
- `validee`, `non_validee`, `reportee`, `annulee`

## Changements

### 1. `src/components/PrescriptionDialog.tsx` (côté chirurgien)
Avant de créer la demande VPA (lors du submit lorsque la case "Demander une VPA" est cochée) :
- Requête `vpa_requests` filtrée par `patient_id` et `statut in (rdv_non_fixe, rdv_fixe, vpa_en_cours)`.
- Si une demande existe → afficher un toast d'erreur explicite (« Une demande de VPA est déjà en cours pour ce patient ») et **ne pas créer** la nouvelle demande. La prescription/consultation continue son flux normal.
- Désactiver également la case à cocher "Demander une VPA" (avec libellé d'aide) dès que le patient est sélectionné et qu'une VPA active est détectée, pour un feedback immédiat avant submit.

### 2. `src/routes/_authenticated/vpa/index.tsx` (liste VPA)
Aucun changement fonctionnel requis : la liste reflètera naturellement l'absence de doublons. (Optionnel : conserver l'affichage en l'état.)

### 3. Pas de migration nécessaire
La contrainte est appliquée applicativement (cohérent avec le reste du module qui gère déjà les statuts via triggers). Pas d'index unique partiel en base pour rester souple si plus tard la règle évolue.

## Vérification
- Tenter de créer une 2ᵉ VPA pour un patient ayant déjà une demande `rdv_non_fixe` → bloquée avec toast.
- Après décision `validee`/`non_validee`/`reportee` ou annulation → nouvelle demande autorisée.