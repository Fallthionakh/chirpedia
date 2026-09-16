# Administrations en retard : confirmation, rattrapage et recalage des heures

## Ce qui change pour le soignant

Quand une administration est dépassée (badge « En retard ») et qu'on clique sur « Marquer », une fenêtre de régularisation s'ouvre au lieu de la fenêtre normale. Elle pose la question :

- **Oui, elle a bien été faite** → on saisit la date et l'heure réelles, plus le motif du retard de saisie.
- **Non, elle n'a pas été faite** → deux possibilités :
  - **Rattraper maintenant** : on indique la date et l'heure du rattrapage et le motif. L'administration est enregistrée comme rattrapée.
  - **Non administrée** : on indique le motif ; la prise est marquée manquée et ne sera pas rattrapée.

Le motif est obligatoire dans tous les cas de retard.

## Recalage des prises suivantes

Après un rattrapage (ou une prise faite tardivement), toutes les prises encore à venir du même traitement sont replanifiées à partir de la nouvelle heure, en conservant le rythme prescrit (par exemple toutes les 8 h). Un récapitulatif s'affiche avant validation : « Les 5 prochaines administrations seront décalées, la suivante le 17/09 à 07:30. » Les prises déjà effectuées ne bougent pas.

## Blocage tant qu'une prise est en retard

Tant qu'une administration d'un traitement est en retard et non régularisée, les prises suivantes du même traitement ne peuvent pas être marquées : leur bouton est désactivé avec l'explication « Régularisez d'abord l'administration du 16/09 15:11 ». Les autres traitements du patient restent utilisables.

## Historique

Chaque régularisation conserve : l'état choisi (faite en retard, rattrapée, non administrée), l'heure réelle, le motif et l'auteur. L'état apparaît dans la ligne du tableau (« Rattrapée le 16/09 16:40 — motif ») et dans la fiche de traitement imprimable.

## Détails techniques

- Migration sur `traitement_executions` : ajout de `statut` (`planifiee`, `faite`, `faite_en_retard`, `rattrapee`, `non_administree`), `motif_retard text`, `rattrapage_de timestamptz` (heure initialement prévue conservée), `regularise_par uuid`, `regularise_le timestamptz`. Trigger de validation : motif obligatoire dès que `statut` vaut `faite_en_retard`, `rattrapee` ou `non_administree`.
- `src/components/SurveillanceTraitements.tsx` : `statusOf` prend en compte le nouveau `statut` ; `ExecutionDialog` se dédouble avec un `LateExecutionDialog` (choix fait / rattrapé / non administré, datetime, motif, aperçu du décalage) ; désactivation des boutons des prises postérieures à une prise en retard non régularisée du même traitement.
- Recalage : nouvelle fonction dans `src/lib/treatment-schedule.ts` qui, à partir de l'heure réelle, du rythme (`frequence_valeur`/`frequence_unite`) et de la liste des exécutions non faites, renvoie les nouveaux `scheduled_at` ; mise à jour groupée en base dans la même action que la régularisation.
- La fiche de traitement (`src/lib/ordonnance-sortie-pdf.ts`) affiche le statut et le motif de chaque prise régularisée.
