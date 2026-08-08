# Regrouper les diagnostics par côté (droit / gauche)

## Objectif

Un diagnostic qui ne diffère que par le côté doit être compté sous un seul libellé, avec le cumul des cas.

Exemple : `FRACTURE DE LA MÉTAPHYSE PROXIMALE DU FÉMUR GAUCHE` (1 cas) + la même à droite (1 cas)
= 1 ligne `FRACTURE DE LA MÉTAPHYSE PROXIMALE DU FÉMUR` avec **2** cas.
Idem pour `FRACTURE DES 2 OS DE L'AVANT-BRAS DROIT / GAUCHE` → 2 cas sur une seule ligne.

## Ce qui change

- Le libellé du diagnostic est nettoyé avant tout comptage : suppression des mentions de côté
  (droit, droite, gauche, bilatéral, bilatérale, D, G, DT, DRT, ainsi que les formes entre parenthèses
  comme « (D) » ou « (G) »), suppression des accents, des espaces multiples et des articles résiduels
  en fin de libellé (« DU », « DE LA », « DE L' », « DES »).
- Les rapports **Consultations**, **Hospitalisations**, **Mises en observation** et **Rapport archives**
  utilisent tous la même règle : ils sont donc recalculés automatiquement avec les regroupements.
- Le rattachement au groupe de pathologie utilise le même libellé nettoyé, donc les deux côtés
  tombent toujours dans le même groupe.
- Les exports (Excel, CSV, PDF) reprennent les libellés regroupés.
- Les fiches patients, consultations et dossiers ne sont **pas** modifiés : le libellé d'origine avec
  le côté reste enregistré et affiché dans les dossiers. Le regroupement ne concerne que les rapports.

## Détails techniques

- `src/lib/rapports.ts` :
  - `normalizeDiag()` étendu : mise en majuscules, suppression des accents, suppression des tokens de
    latéralité en fin ou en milieu de chaîne via regex `\b(DROITE?|GAUCHE|BILAT(ERAL(E|ES)?)?|DTS?|DRT|[DG])\b`
    (le token isolé `D`/`G` n'est retiré que s'il n'est pas le seul mot), nettoyage des articles
    orphelins terminaux et des espaces/ponctuations résiduels.
  - Le rapprochement souple existant dans `resolvePathoGroupe()` continue de fonctionner sur cette base.
- Consommateurs déjà branchés sur ces fonctions, aucun changement de logique requis :
  `src/routes/_authenticated/rapports/consultations.tsx`,
  `src/routes/_authenticated/rapports/hospitalisations.tsx` (utilisé aussi par `observations.tsx`),
  `src/components/RapportArchivesStandard.tsx`.
- Le drill-down (clic sur un chiffre) filtre les patients avec la même normalisation, afin d'afficher
  les cas des deux côtés sous la ligne regroupée.

## Vérification

Contrôle sur le jeu de données archives : les paires connues (`TRAUMA FERME COUDE GAUCHE` / `DROIT`,
`CRYPTORCHIDIE GAUCHE` / `DROITE`, `HYDROCELE DROITE` / `BILATERALE`) doivent apparaître en une seule
ligne dont le total égale la somme des variantes.
