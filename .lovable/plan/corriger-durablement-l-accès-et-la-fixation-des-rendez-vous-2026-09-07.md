# Corriger durablement l’accès et la fixation des rendez-vous VPA

## Objectif
Rétablir l’accès au compte administrateur concerné, sécuriser le passage de la connexion vers l’application et rendre la fixation d’un rendez-vous VPA fiable, cohérente et vérifiable.

## Constats vérifiés
- Le compte administrateur concerné existe, son adresse est confirmée, il est actif, non bloqué et possède toujours le rôle administrateur.
- Le service d’authentification et la base de données répondent normalement.
- Le journal d’authentification enregistre un rejet `Invalid login credentials` pour la tentative montrée : le mot de passe présenté ne correspond pas au mot de passe actuellement enregistré. Le mot de passe stocké ne peut pas être lu pour déterminer quand ou par qui il a changé.
- La fixation VPA a produit une erreur de contrôle d’accès lors de l’ajout dans le calendrier.
- L’écran VPA envoie aussi des niveaux d’urgence incompatibles avec les valeurs autorisées par la base (`programme/urgent/urgence` au lieu de `programmee/urgente/tres_urgente`).
- L’ajout au calendrier ignore actuellement l’erreur retournée et affiche malgré tout « Rendez-vous fixé et ajouté au calendrier ».

## Modifications prévues

### 1. Rétablir l’accès administrateur
- Réinitialiser uniquement le mot de passe du compte concerné vers le dernier mot de passe explicitement convenu avec vous, sans modifier son adresse, son rôle, son statut ni les réglages généraux de connexion.
- Normaliser l’adresse saisie (espaces retirés et minuscules) avant la connexion.
- Après identification, attendre la confirmation effective de la session avant d’ouvrir le tableau de bord afin qu’aucune page protégée ne parte sans autorisation.
- Conserver les protections existantes qui empêchent l’administrateur de modifier ou désactiver accidentellement son propre compte depuis la gestion des utilisateurs.
- Afficher un message français clair en cas de véritable identifiant erroné, sans exposer d’information sensible.

### 2. Corriger la fixation des rendez-vous VPA
- Aligner tous les choix d’urgence VPA sur les valeurs réellement acceptées par la base, y compris l’action « recevoir en urgence ».
- Regrouper la mise à jour de la VPA et l’ajout du rendez-vous au calendrier dans une opération authentifiée et atomique : soit les deux réussissent, soit aucune modification partielle n’est conservée.
- Vérifier explicitement l’utilisateur connecté, le patient, la date et les droits avant l’écriture.
- Ne plus masquer les erreurs : afficher le motif réel de l’échec et ne montrer le message de réussite qu’après confirmation des deux enregistrements.
- Éviter la création d’un doublon de calendrier lors d’un nouvel enregistrement ou d’un double-clic.

### 3. Ajouter « SAU » aux structures de référence
- Ajouter la valeur « SAU » (Service d’accueil des urgences) à la liste déroulante des structures de référence lors de la création/modification d’un patient.
- Vérifier que la valeur est bien acceptée par la base et s’affiche dans les fiches et rapports.

### 4. Vérifications anti-régression
- Tester une connexion réelle avec le compte administrateur jusqu’au tableau de bord.
- Vérifier qu’une session expirée retourne proprement à la connexion sans écran blanc ni appel protégé sans autorisation.
- Créer une demande VPA avec chacun des trois niveaux d’urgence autorisés.
- Fixer puis modifier un rendez-vous VPA et confirmer sa présence unique dans le calendrier avec la bonne date, heure, patient et statut.
- Tester un refus d’accès volontaire pour confirmer que les règles de sécurité restent actives.

## Limites et sécurité
- Cette intervention modifie le mot de passe du seul compte concerné, conformément à votre demande de rétablissement d’accès. Elle ne change aucun autre compte ni la configuration globale de connexion.
- Aucun mot de passe ne sera affiché dans les journaux, le code ou le compte rendu.
