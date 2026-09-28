# Corriger le blocage de Recherche et statistiques

## Objectif
Empêcher Firefox de se figer pendant la saisie, tout en conservant la recherche tolérante, les archives et tous les résultats.

## Mise en œuvre
- Mettre en cache la normalisation et le classement des libellés afin de ne plus reparcourir tout le référentiel pour chaque dossier et chaque frappe.
- Utiliser les valeurs déjà normalisées des lignes cliniques pendant le filtrage, au lieu de recalculer leur diagnostic.
- Différer légèrement l'application des champs texte pour garder la saisie fluide, sans changer les filtres affichés ni les données.
- Vérifier les recherches courtes et longues, les abréviations et le comptage sur les données actuelles et archivées.

## Validation
- Contrôler la compilation et les erreurs d'exécution.
- Mesurer le temps de filtrage sur l'ensemble des dossiers avec plusieurs recherches représentatives.
- Vérifier que les résultats restent identiques avant et après l'optimisation.
