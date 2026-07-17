## Objectif

Dans `src/routes/_authenticated/patients/nouveau.tsx`, améliorer le bloc « Âge * » et supprimer deux sections d'antécédents.

## Modifications

### 1. Mode « Date de naissance »
Actuellement : seul le champ date est affiché.
Ajouter deux champs en lecture seule à côté :
- **Tranche d'âge** — calculée depuis `form.date_naissance` (via `trancheAge()` déjà exporté par `@/lib/medical`).
- **Type** — dérivé de cette tranche via `typeFromTranche()` (équivalent à `typeAgeFor({date_naissance})`).

Layout : passer en `grid md:grid-cols-3` (DDN | Tranche | Type).

### 2. Mode « Âge (valeur) »
Actuellement : un seul champ « Valeur » + « Unité » (ans OU mois) + tranche calculée.
Refonte pour permettre « 2 ans 6 mois » :
- Remplacer le couple Valeur/Unité par deux champs séparés : **Années** (0–15) et **Mois** (0–11), + option « Inconnu » via une case ou l'entrée "inconnu" dans Années.
- Convertir en mois totaux (`ans*12 + mois`) puis appeler `trancheFromAgeUnit(totalMois, "mois")` pour calculer la tranche.
- Ajouter le champ **Type** en lecture seule (via `typeFromTranche(tranche)`).

Layout : `grid md:grid-cols-4` (Années | Mois | Tranche | Type).

Validation : au moins une des deux valeurs > 0, ou mode « Inconnu ». Persistance en base inchangée (seule `tranche_age` est stockée — DDN reste `null` dans ce mode).

### 3. Mode « Tranche d'âge »
Déjà OK (Tranche + Type). Aucun changement.

### 4. Suppression
Retirer entièrement les deux `<Section>` :
- « Antécédents personnels » (lignes 345–352)
- « Antécédents familiaux » (lignes 354–360)

Conserver les champs `atcd_*` dans le state avec valeur `""` pour éviter tout impact sur l'insert (les colonnes existent en base et resteront vides). Aucune migration SQL.

## Détails techniques

- Fichier unique modifié : `src/routes/_authenticated/patients/nouveau.tsx`.
- Nouveaux états locaux : `ageAns` (string), `ageMois` (string) — remplacent `ageNum`/`ageUnit` pour le mode « num ».
- `trancheCalculee` recalculé : `ageMode === "num" ? (isInconnu ? "inconnu" : trancheFromAgeUnit(ans*12 + mois, "mois")) : ...`.
- Pas de changement de schéma ni des composants d'affichage patients.
