# Enrichir les encadrés de la fiche d’hospitalisation

## Modifications
- Dans l’encadré « Exéat », afficher le prochain rendez-vous du patient avec sa date, son heure et son motif.
- Rendre ce rendez-vous cliquable pour ouvrir sa modification, sans créer de doublon.
- Afficher dans le même encadré les consignes de sortie et les consignes patient liées à cette hospitalisation.
- Dans l’encadré « Informations », ajouter les dates des hospitalisations antérieures du patient, triées des plus récentes aux plus anciennes.
- Rendre chaque date cliquable pour ouvrir directement la fiche d’hospitalisation correspondante.

## Vérifications
- Vérifier les états sans rendez-vous, sans consigne et sans ancienne hospitalisation.
- Vérifier à l’écran les liens et la modification du rendez-vous, sans modifier les données médicales existantes.
- Contrôler la compilation et les erreurs de la page.

## Détails techniques
- Charger uniquement les rendez-vous actifs et les hospitalisations non supprimées du patient.
- Réutiliser l’interface existante de modification des rendez-vous afin de conserver les règles et validations actuelles.
