## Objectif

Permettre à l'administrateur (page `admin/utilisateurs`) de :
1. **Voir le profil** d'un utilisateur avec la liste détaillée des fonctionnalités auxquelles il a accès.
2. **Cocher/décocher** chaque fonctionnalité pour définir : Aucun / Lecture seule / Éditeur.
3. Configurer ces permissions **dès la création** du compte (pas seulement en modification).

Aujourd'hui, la matrice existe déjà dans le dialog « Modifier », mais il n'y a pas de vue « profil » ni de configuration à la création.

## Modifications

### 1. Action « Voir le profil » dans la liste des comptes
`src/routes/_authenticated/admin/utilisateurs.tsx` — ajouter un bouton **Profil** (icône `UserCircle`) à côté de « Modifier ». Il ouvre un `Dialog` en **lecture seule** qui affiche :
- Identité (prénom, nom, email), statut actif/en ligne, dernière connexion, durée de la dernière session.
- Rôles attribués (badges).
- **Liste des fonctionnalités accessibles**, groupée (Pilotage, Patients, Consultations, …) — chaque ligne indique le niveau : **Éditeur** (vert), **Lecture seule** (bleu), ou masquée si « Aucun ».
- Bouton « Modifier les permissions » qui bascule vers le dialog d'édition existant sur l'onglet Permissions.

Les données proviennent de `listFeaturePermissions` (existant) fusionnées avec `deriveFromRoles(roles)` — même logique que l'édition.

### 2. Onglet Permissions à la création
Toujours dans `utilisateurs.tsx`, transformer le formulaire « Nouveau compte » en `Tabs` (Informations / Rôles / Permissions), identique à l'édition :
- Onglet Permissions préchargé via `deriveFromRoles(selRoles)` et recalculé si les rôles changent.
- L'admin peut alors cocher/décocher avant la création.

### 3. Étendre `createAppUser`
`src/lib/admin-users.functions.ts` — accepter un champ optionnel `permissions?: { feature_key, access }[]`. Après la création du user et l'insertion des rôles, si `permissions` est fourni, insérer les lignes dans `user_feature_permissions` (comme `setFeaturePermissions` le fait déjà).

Aucune migration SQL nécessaire — les tables `user_feature_permissions` et les policies existent déjà.

## Détails techniques

- Réutiliser `FeaturePermissionsMatrix` et `deriveFromRoles` sans les modifier.
- Le composant « Profil » sera un nouveau petit composant local (ou inline) qui affiche la matrice en mode read-only : réutiliser `FEATURES`/`FEATURE_GROUPS` pour l'affichage groupé.
- Le bouton « Modifier les permissions » du profil appelle simplement `setEditing(...)` avec l'utilisateur et pré-sélectionne l'onglet Permissions (ajouter un `defaultValue` dynamique aux `Tabs`).
- La mutation `createMut` passe désormais aussi `permissions` (map filtrée pour ne garder que les valeurs différentes du dérivé rôles, ou tout envoyer — au plus simple, tout envoyer).

## Portée volontairement exclue

- Pas de modification du modèle de données ni des rôles/permissions.
- Pas de changement RLS.
- Pas de refonte UI globale, seulement les deux dialogs et un bouton.