## Problème
Le mode **Programmation Express** insère dans `programmation_interventions`. Les politiques RLS actuelles limitent l'accès à : administrateur, chirurgien, médecin anesthésiste (+ infirmier/archiviste en lecture). La **secrétaire** est donc bloquée à l'INSERT (erreur "new row violates row-level security policy") et ne voit rien en lecture — d'où l'entrée qu'elle a créée invisible pour elle mais visible pour vous.

## Correction (migration SQL)
Ajouter le rôle `secretaire` aux politiques de `programmation_interventions` :

- `prog_select` : ajouter `secretaire` à la liste des rôles autorisés en lecture.
- `prog_write` : ajouter `secretaire` aux rôles autorisés en INSERT/UPDATE/DELETE (USING + WITH CHECK).

Aucune autre table n'est modifiée. Aucune modification de code côté client n'est nécessaire — le dialogue Express fonctionnera dès que les politiques accepteront le rôle secrétaire.

## Vérification
- La secrétaire peut créer une programmation via Express sans erreur.
- Elle voit dans la liste du programme opératoire les entrées qu'elle vient de créer (ainsi que celles des autres rôles).
