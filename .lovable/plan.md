## Objectif

Faire apparaître dans le **PDF « Programme opératoire »** (export en masse / sélection) les colonnes demandées :

Date · Âge · Prénom · Nom · N° VPA · Diagnostic · Indication · Observation

## Modification

Fichier unique : `src/routes/_authenticated/interventions/index.tsx`, fonction `pdfMass` (autour des lignes 283-302).

Nouvelles colonnes du tableau, dans cet ordre :

```text
Date | Âge | Prénom | Nom | N° VPA | Diagnostic | Indication | Observation
```

- **Date** : `formatDate(r.date_prevue)` (heure retirée pour rester lisible ; possibilité de la conserver si vous préférez — à confirmer).
- **Prénom / Nom** : deux colonnes séparées (`r.patient.prenom`, `r.patient.nom`) au lieu de la colonne fusionnée « Patient ».
- **N° VPA** : `N°{numero_vpa} · {date_vpa}` si présent, sinon vide.
- **Observation** : mappé sur le champ existant `commentaire` de `programmation_interventions` (aucun autre champ « observation » n'existe dans la table).

Colonnes actuelles retirées du PDF en masse : Heure, N° dossier, Ancien n°, Type, Salle, Chirurgien, Statut (conformes à votre demande qui liste uniquement les 8 champs ci-dessus).

## Hors périmètre

- Le PDF individuel (`pdfIndividuel`) et le tableau à l'écran ne sont pas modifiés.
- Aucun changement de base de données, ni de logique métier.

## Points à confirmer

1. « Observation » = champ **commentaire** existant ? (oui/non)
2. Conserver l'**heure** à côté de la date, ou date seule ?
3. Faut-il aussi appliquer ces mêmes colonnes au **PDF individuel** ?
