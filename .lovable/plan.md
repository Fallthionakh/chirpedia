## Objectif
Dans le dialog **Programmer une intervention** (`src/routes/_authenticated/interventions/index.tsx`, composant `ProgrammerDialog`) :

1. Transformer *Type d'intervention* en **combobox multi-choix**, avec ajout à la volée si la valeur saisie n'existe pas dans `types_interventions` (l'ajout à la volée existe déjà en mono-choix ; on conserve le comportement en l'étendant au multi-choix).
2. **Garantir le pré-remplissage** de :
   - *N° VPA*, *Date VPA*, *Responsable VPA* — depuis la VPA validée la plus récente du patient sélectionné.
   - *Diagnostic* — depuis le champ `diagnostic` de la VPA validée (déjà présent mais renforcé pour toujours écraser un pré-remplissage vide et signaler la source).

## Détail des modifications

Fichier unique modifié : `src/routes/_authenticated/interventions/index.tsx` (composant `ProgrammerDialog` uniquement).

### Type d'intervention — multi-choix

- Remplacer l'état `type: string` par la même string stockée sous forme `"A, B, C"` (compatible avec la colonne text `programmation_interventions.type_intervention` — aucune migration DB).
- Dériver un tableau `selectedTypes` = split par `", "`.
- UI : puces retirables au-dessus + champ recherche avec liste filtrée (masquer les déjà sélectionnés). Clic sur un item → toggle add. Bouton **+ Ajouter « … »** inchangé : insertion dans `types_interventions` puis ajout à la sélection.
- Validation `save` : bloquer si `selectedTypes.length === 0`.
- Payload `type_intervention: selectedTypes.join(", ")`.
- Pré-remplissage depuis la VPA validée : `intervention_prevue` peut contenir plusieurs entrées séparées par `;` ou `,` → split et injection en tags initiaux (au lieu de garder seulement la première).
- Édition d'une programmation existante : `initial.type_intervention` (string mono ou multi) est parsée par le même split → aucune régression sur les enregistrements actuels.

### Pré-remplissage VPA (N° VPA, Date VPA, Responsable VPA, Diagnostic)

Le `useEffect` existant (déclenché quand `patient` change et hors mode édition) est conservé et corrigé :

- Élargir la requête pour retomber sur la VPA validée la plus récente même si `date_realisation_vpa` est null, via un second `order("created_at", { ascending: false })` en tiebreaker.
- Champ *N° VPA* : utiliser `numero_vpa` réel de `vpa_requests` s'il existe ; sinon conserver la dérivation actuelle depuis l'uuid.
- Ajouter, sous chaque champ pré-rempli, un petit indicateur `Pré-rempli depuis la VPA validée` (masqué dès que l'utilisateur modifie la valeur), sur le modèle déjà utilisé dans `PrescriptionDialog` / `SpecialtyPrescriptionDialog`.
- Ne jamais écraser une saisie manuelle : `setX((v) => v || …)` (déjà en place, conservé).
- Le fallback existant (dernière consultation) pour le diagnostic est conservé pour les patients sans VPA validée avec diagnostic renseigné.

### Vérification de la donnée

Contrôler via `supabase--read_query` (avant/pendant implémentation) que `vpa_requests` de test contient bien `diagnostic`, `anesthesiste_nom`, `date_realisation_vpa`, `numero_vpa` non nuls pour valider le pré-remplissage — sinon, remonter à l'utilisateur que la VPA source doit être complétée pour que le pré-remplissage ait un effet visible.

## Non-régression

- Aucune migration DB, aucun changement de type de colonne.
- Onglets *Interventions*, *Programme*, PDF (dossier complet, impression programme) : affichent `type_intervention` tel quel — la représentation comma-separated reste lisible.
- Édition d'une programmation créée avant ce changement : parsing tolérant (`, ` puis `;`) — l'ancien mono-choix apparaît en un seul tag.
- Onglets non concernés (`ancien` prescription/VPA/kine/plâtre) inchangés.
