# Poids du patient : saisie et report automatique

## Objectif

Pouvoir noter le poids en consultation et à chaque prise de constantes, puis le retrouver déjà rempli au moment de prescrire un traitement.

## Saisie du poids

- **Consultation** (création et modification) : un champ « Poids (kg) » dans le bloc clinique, à côté des plaintes et de l'examen clinique. Facultatif.
- **Prise de constantes (surveillance)** : un champ « Poids (kg) » ajouté au formulaire de surveillance, affiché dans le tableau de suivi et dans les indicateurs récents, avec une courbe d'évolution comme la température.
- Contrôle de saisie : valeur positive, maximum 500 kg, une décimale.

## Report automatique dans la prescription

- À l'ouverture du formulaire de traitement, le champ « Poids actuel (kg) » se remplit tout seul avec le poids le plus récent du patient, quelle que soit sa provenance (constantes, consultation, ou dernière prescription).
- Une mention discrète indique l'origine et la date du poids repris, par exemple « Poids du 14/09 (constantes) ».
- Le prescripteur peut toujours corriger la valeur ; la valeur validée reste celle enregistrée dans la prescription.
- Même comportement dans la prescription d'hospitalisation, la fiche VPA et le traitement de sortie de l'exéat, qui utilisent le même formulaire.

## Vérifications

- Saisir un poids en consultation puis ouvrir une prescription : le poids apparaît.
- Saisir ensuite un poids plus récent en constantes : c'est celui-là qui est proposé.
- Aucun poids enregistré : le champ reste vide comme aujourd'hui.
- Les consultations, surveillances et prescriptions déjà enregistrées restent lisibles et inchangées.

## Détails techniques

- Migration : ajout de `poids` (numeric) sur `consultations` et sur `hospital_surveillance`, avec contrôle de plage dans le trigger de validation correspondant ; aucun champ existant supprimé.
- Fonction utilitaire partagée `getLatestWeight(patientId)` qui interroge, par date décroissante, `hospital_surveillance.poids`, `consultations.poids` et `traitements.poids_prescription`, en excluant les enregistrements supprimés, et renvoie valeur + source + date.
- `TraitementDialog` (`TraitementPrescriptionForm`) initialise `weight` depuis ce résultat sans écraser une saisie manuelle en cours.
