# Mot de passe oublié — envoi à l'administrateur

Ajouter un lien « Mot de passe oublié ? » sur la page de connexion. Au clic, l'application envoie automatiquement une demande de réinitialisation par e-mail à l'administrateur (wommatsn@gmail.com), puis affiche une fenêtre de confirmation :

> « Un mail de réinitialisation de mot de passe a été envoyé à l'administrateur pour toute information veuillez vous rapprocher de Dr DANIEL. Merci »

Ce comportement s'applique à tous les comptes créés.

## Étape préalable : domaine d'envoi

L'envoi d'un vrai e-mail nécessite un domaine que vous possédez (ex. `chirped.sn`). Je vous présenterai la fenêtre de configuration du domaine ; une fois les enregistrements DNS ajoutés, l'envoi devient actif (la vérification DNS peut prendre jusqu'à 72 h). Le reste de la fonctionnalité est construit immédiatement, sans attendre la vérification.

## Ce qui sera construit

1. **Page de connexion** : lien « Mot de passe oublié ? » sous le champ mot de passe. Il demande l'e-mail du compte (pré-rempli avec ce qui est déjà saisi), puis envoie la demande.
2. **Fenêtre de confirmation** : popup affichant exactement le message demandé, quel que soit le résultat (aucune information n'est divulguée sur l'existence du compte).
3. **E-mail à l'administrateur** : un message envoyé à wommatsn@gmail.com contenant :
   - l'e-mail du compte concerné, la date et l'heure de la demande,
   - un lien sécurisé de réinitialisation à transmettre à l'utilisateur (valable un temps limité),
   - un rappel : l'administrateur peut aussi réinitialiser directement depuis Administration → Utilisateurs.
4. **Page de définition du nouveau mot de passe** (`/reset-password`) : accessible via le lien, avec double saisie et confirmation.
5. **Journalisation** : chaque demande est enregistrée dans le journal d'audit (compte concerné, date).
6. **Protection anti-abus** : une même adresse ne peut déclencher qu'une demande toutes les quelques minutes.

## Détails techniques

- Infrastructure e-mail Lovable : mise en place de la file d'envoi et des routes d'envoi/prévisualisation/désabonnement, puis modèle React Email « demande de réinitialisation » aux couleurs de l'application.
- Route publique d'action (`src/routes/api/public/...`) : valide l'adresse saisie (Zod), vérifie l'existence du compte côté serveur (service role), génère un lien de récupération via l'API Auth Admin (`generateLink` type `recovery`, redirection vers `/reset-password`), puis met l'e-mail en file vers l'adresse administrateur avec une clé d'idempotence. La réponse est toujours identique côté client.
- Nouvelle route publique `src/routes/reset-password.tsx` : lit le jeton de récupération, appelle `supabase.auth.updateUser({ password })`, puis redirige vers `/auth`.
- Adresse administrateur stockée en constante serveur, facilement modifiable.
