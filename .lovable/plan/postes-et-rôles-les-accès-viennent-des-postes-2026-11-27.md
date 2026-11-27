# Postes et rôles : les accès viennent des postes

## Ce que vous obtiendrez
- Une page **Administration → Postes et rôles** pour créer, renommer, désactiver un poste et régler ses attributs :
  - **Rôles conférés** (Chirurgien pédiatre, Infirmier(ère), Secrétaire…, plusieurs possibles)
  - **Permissions** par fonctionnalité (Aucun / Lecture / Éditeur), avec les réglages rapides actuels
  - **Responsabilités RH** : gérer les fiches, gérer le calendrier de garde, traiter les mots de passe oubliés
- Les 7 postes actuels sont repris avec leurs responsabilités d'aujourd'hui (Chef de service : fiches + mots de passe ; Major et Surveillant : calendrier).
- Sur un compte (création ou modification), vous choisissez **un ou plusieurs postes**. L'agent reçoit aussitôt les rôles, permissions et responsabilités de tous ses postes cumulés.
- Retirer un poste retire les accès qu'il donnait ; les rôles attribués directement aujourd'hui sont conservés.
- Quand une personne change, il suffit de déplacer le poste vers le compte du successeur.
- La fiche RH liée à un compte affiche ses postes.
- Seuls les administrateurs modifient les postes ; le guide Aide est mis à jour.

## Détails techniques
- Nouvelles tables `postes` (code, libellé, rôles `app_role[]`, permissions jsonb, drapeaux RH, actif) et `user_postes` (compte ↔ poste, plusieurs par compte), avec RLS : lecture personnel, écriture administrateur.
- Reprise : les 7 postes sont insérés, `profiles.poste` est copié dans `user_postes`, les modèles de permissions « poste » sont copiés dans `postes.permissions`. `profiles.poste` est marqué obsolète, rien n'est supprimé.
- `has_role` / `has_any_role` vérifient aussi les rôles des postes : toutes les règles de sécurité existantes suivent sans autre changement.
- `rh_manage_agents`, `rh_manage_calendar`, `can_manage_password_resets` lisent les drapeaux des postes de l'utilisateur.
- Calcul client des droits : rôles directs ∪ rôles des postes, puis permissions des postes ajoutées (le niveau le plus haut gagne). Tests sur le cumul et le retrait.
- Les modèles par **fonction RH** restent sur la page actuelle.
