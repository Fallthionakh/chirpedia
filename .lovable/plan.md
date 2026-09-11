# Refonte de la prescription et du suivi des traitements

## Objectif

Transformer la prescription actuelle en une interface guidée, adaptée aux médicaments injectables, aux traitements personnalisés et aux perfusions, tout en conservant les traitements déjà enregistrés.

## Parcours de prescription

- Réorganiser l’écran en trois choix clairs : **Médicament**, **Perfusion**, **Acte infirmier**.
- Afficher pour tout traitement les champs structurés : nom, dosage, unité, voie, nombre de prises, fréquence (par jour, par heure ou par minute), date/heure de début, durée et délai d’alerte.
- Demander le **poids actuel à chaque prescription** lorsqu’un calcul au kilogramme est utilisé.
- Afficher immédiatement un récapitulatif lisible avant validation : dose par prise, dose quotidienne, horaires prévus et durée.
- Conserver un champ libre pour prescrire un médicament absent des propositions.

## Médicaments et calculs

- Proposer des raccourcis pour :
  - Ceftriaxone injectable : choix manuel de la dose entre 50 et 200 mg/kg, en 1 ou 2 prises.
  - Amoxicilline–acide clavulanique injectable : 80 mg/kg, répartis en 3 prises.
  - Gentamicine injectable : choix manuel entre 3 et 5 mg/kg, en 1 prise.
  - Paracétamol injectable : saisie structurée du dosage et du nombre de prises, sans imposer une valeur automatique non confirmée.
- Calculer les quantités à partir du poids saisi, mais laisser le prescripteur confirmer ou ajuster le résultat avant enregistrement.
- Contrôler les valeurs : poids positif, dosage et durée valides, dose dans la plage prévue lorsqu’une molécule prédéfinie est choisie.
- Présenter les calculs comme une aide à la prescription, avec la dose réellement validée enregistrée dans le dossier.

## Horaires automatiques

- Générer les prises suivantes à partir de l’heure de début :
  - fréquence « par jour » : répartition régulière sur 24 heures selon le nombre de prises ;
  - fréquence « par heure » ou « par minute » : répétition selon l’intervalle choisi ;
  - arrêt automatique à la fin de la durée prescrite.
- Montrer la liste des premiers horaires avant validation pour permettre une vérification immédiate.
- Protéger contre les calendriers incohérents ou démesurés avant leur enregistrement.

## Relais oral

- Permettre de préparer dès la prescription injectable un relais per-os avec médicament, dosage, rythme, durée et date de début proposée.
- À la dernière prise injectable, afficher une action permettant de confirmer, modifier ou refuser ce relais.
- Créer les horaires du relais uniquement après confirmation, tout en gardant le lien avec le traitement injectable d’origine.

## Perfusion de sérum glucosé

- Ajouter un formulaire dédié avec concentration/type du sérum, volume, durée et débit en gouttes par minute.
- Permettre plusieurs ajouts dans la même perfusion, chacun avec produit, quantité et unité, par exemple NaCl 1,5 g, KCl 0,75 g et calcium 5 cc.
- Afficher une synthèse complète de la poche et de son débit dans la prescription et dans le tableau de contrôle.

## Tableau de contrôle et alertes

- Refaire le suivi sous forme de tableau facilement lisible avec les états **Fait**, **À faire dans**, **En retard** et **Suspendu**.
- Ajouter une action de suspension/reprise avec motif, auteur et date, sans effacer l’historique des administrations déjà réalisées.
- Mettre en évidence les prises proches, en retard et suspendues avec des alertes contrastées.
- Conserver l’enregistrement de l’heure réelle, de l’utilisateur et de l’observation pour chaque administration.
- Regrouper et filtrer les lignes par traitement et par état afin d’éviter une liste difficile à parcourir.

## Données et sécurité

- Étendre les traitements avec des champs structurés pour le poids de prescription, le calcul au kg, les doses validées, la fréquence, la perfusion, le relais oral et la suspension.
- Conserver les anciens champs pour assurer la lecture des prescriptions existantes et prévoir un affichage compatible.
- Ajouter les droits d’accès et politiques nécessaires aux nouvelles données, sans modifier les rôles médicaux actuels.
- Valider toutes les saisies dans l’interface et côté serveur avec des limites de longueur, des nombres positifs et des valeurs autorisées.

## Vérifications

- Tester les calculs au poids aux bornes de chaque plage et les rythmes de 1, 2, 3 et 4 prises par jour.
- Vérifier les fréquences en minutes/heures, les changements de date, la durée et la dernière prise.
- Tester la perfusion avec zéro, un et plusieurs ajouts.
- Tester la planification puis la confirmation/refus du relais oral.
- Vérifier chaque état du tableau, la suspension/reprise, les alertes, et la compatibilité avec les traitements existants.
- Contrôler le parcours dans les consultations, hospitalisations, observations et VPA sur ordinateur et mobile.

## Détails techniques

- Faire évoluer `traitements` et `traitement_executions` par migration, sans supprimer ni réécrire les données existantes.
- Centraliser les calculs et la création des échéances dans des fonctions validées, utilisées par tous les écrans de prescription.
- Utiliser des composants dédiés pour le calcul de dose, la composition de perfusion, le relais oral et l’aperçu des horaires.
