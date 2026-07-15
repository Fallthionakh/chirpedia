## Objectif
Dans le popup « Impression groupée · tickets 6×5 cm » du tableau de bord, afficher un aperçu de la liste des rendez-vous concernés par la période sélectionnée, en plus des boutons Imprimer / PDF.

## Changement
Fichier : `src/routes/_authenticated/dashboard.tsx` — composant `ImpressionGroupee` (autour des lignes 290-330).

1. Élargir le `DialogContent` (`max-w-md` → `max-w-2xl`).
2. Charger automatiquement la liste dès l'ouverture et à chaque changement de `debut` / `fin` via un `useEffect` (debounce léger) qui appelle la logique déjà présente dans `fetch()` et stocke le résultat dans un `useState<RdvTicket[]>`.
3. Sous les deux champs de dates, insérer un bloc « Aperçu (N rendez-vous) » :
   - Liste scrollable (`max-h-72 overflow-auto`) avec une ligne par RDV : date + heure, nom & prénom patient, N° dossier, type (badge), motif tronqué.
   - État vide : « Aucun rendez-vous sur la période ».
   - État chargement : petit skeleton / « Chargement… ».
4. Afficher le compteur total à côté du titre « Aperçu » et sur le bouton PDF (« PDF (N) »).
5. Réutiliser la liste déjà chargée dans `dl` / `pr` (éviter un second appel réseau si la liste courante correspond à la période).

## Notes
- Aucun changement backend / RLS ; simple lecture supplémentaire déjà autorisée.
- Style aligné sur les autres listes du dashboard (bordures fines, `text-xs`, alternance `even:bg-muted/40`).
- Pas de modification du bouton d'ouverture ni du reste du tableau de bord.
