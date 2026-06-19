## Objectif

Mettre en place un système RBAC complet avec 7 rôles, permissions granulaires, masquage des menus/actions selon les droits, et journal d'audit. Interface admin pour attribuer plusieurs rôles par utilisateur.

## État actuel

- Table `user_roles` existe avec enum `app_role` à 4 valeurs : `administrateur`, `chirurgien`, `infirmier`, `secretaire`.
- Table `audit_log` existe déjà (7 colonnes, 2 policies) — à réutiliser plutôt que d'en recréer une.
- Fonction `has_role(uuid, app_role)` et `is_admin(uuid)` déjà en place.
- Page `/admin/utilisateurs` permet un seul rôle par utilisateur (remplace l'ancien lors d'update).
- Hook `useRoles` retourne `isAdmin` uniquement.
- Sidebar `AppLayout` affiche tous les menus sans filtre.

## Plan

### 1. Base de données (migration)

**Étendre l'enum `app_role`** avec les 3 nouveaux rôles :
- `medecin_anesthesiste`
- `technicien_radiologie`
- `archiviste`

**Permettre plusieurs rôles par utilisateur** : la table `user_roles` a déjà `unique(user_id, role)` — pas de changement de structure, juste autoriser l'UI à en ajouter plusieurs.

**Modèle de permissions par code (pas de tables `permissions`/`role_permissions`)** : pour rester simple et performant côté front, on définit les permissions comme des codes (`patients.read`, `patients.write`, `interventions.delete`, `admin.users`, etc.) et on les **mappe en TypeScript** à partir des rôles (source de vérité partagée client + RLS). Aucune table `permissions` n'est créée — cela évite une couche d'admin inutile et reste cohérent avec les RLS existantes. Si vous voulez des permissions modifiables en base sans déploiement, dites-le, je bascule sur une vraie table `role_permissions`.

**Audit** : on réutilise `public.audit_log` existant. Ajout d'un helper RPC `log_audit(action text, module text, entity_id uuid, details jsonb)` (SECURITY DEFINER) qui insère pour `auth.uid()`. RLS : seuls les admins peuvent lire.

**Modifier `handle_new_user`** : conserver "premier user = admin, sinon secrétaire".

### 2. Couche permissions (frontend)

Nouveau fichier `src/lib/permissions.ts` :
- Type `Permission` (union de codes : `dashboard.view`, `patients.read`, `patients.write`, `patients.delete`, `consultations.*`, `hospitalisations.*`, `interventions.*`, `operative_reports.*`, `examens.*`, `lits.manage`, `rdv.*`, `rapports.view`, `admin.users`, `admin.settings`, `audit.view`, …).
- Map `ROLE_PERMISSIONS: Record<AppRole, Permission[]>` reflétant le cahier des charges.
- Helpers `hasPermission(roles, perm)`, `hasAnyPermission(roles, perms[])`.

Étendre `useRoles` pour exposer `roles[]`, `can(perm)`, `canAny(perms[])`, `isAdmin`.

### 3. Masquage UI

- **Sidebar (`AppLayout`)** : filtrer les entrées de menu via `can(perm)` (chaque entrée déclare la permission requise).
- **Boutons Ajouter/Modifier/Supprimer** dans les pages clés (patients, consultations, hospitalisations, interventions, lits, rapports, utilisateurs) : conditionner avec `can(...)`. Les pages dont le rôle n'a aucun accès affichent un message "Accès refusé" (composant partagé).
- **Garde de route** : créer un wrapper `<RequirePermission perm="...">` utilisé dans les composants de route les plus sensibles (admin, intervention.delete, etc.).

### 4. Multi-rôles dans l'admin

`src/routes/_authenticated/admin/utilisateurs.tsx` :
- Remplacer le `<select>` rôle unique par une liste de cases à cocher (multi-sélection des 7 rôles).
- `createAppUser` / `updateAppUser` / `updateUserRole` (dans `admin-users.functions.ts`) : prendre `roles: AppRole[]` au lieu de `role: AppRole` ; remplacement atomique (delete + insert all).
- Tableau : afficher tous les rôles sous forme de badges.

### 5. Journal d'audit

- Server fn `logAudit({ action, module, entity_id?, details? })` (avec `requireSupabaseAuth`) appelant la RPC `log_audit`.
- Hooks d'appel dans les mutations clés : création/modif/suppression patient, consultation, hospitalisation, intervention, exéat, utilisateur, attribution de rôle.
- Nouvelle page **`/admin/audit`** (admin uniquement) : liste paginée filtrable par utilisateur / module / date, export CSV.

### 6. Documentation utilisateur

Petit panneau d'aide dans `/admin/utilisateurs` décrivant ce que chaque rôle peut faire (texte issu du cahier des charges).

## Détails techniques

- Migration unique : `ALTER TYPE app_role ADD VALUE …` (×3), helper `log_audit`, politique d'écriture audit.
- `permissions.ts` est la **source de vérité** des droits frontend ; les RLS Supabase restent la garde de sécurité réelle côté serveur (déjà en place sur la plupart des tables — à compléter au cas par cas si des restrictions plus fines deviennent nécessaires, p.ex. interdire `DELETE` aux infirmiers via une policy).
- Aucune modification des fichiers Supabase auto-générés.
- Les rôles `medecin_anesthesiste`, `technicien_radiologie`, `archiviste` n'ont pas encore d'écrans dédiés (bloc opératoire, radiologie). Ils sont définis dans `permissions.ts` mais les nouveaux modules ne sont pas créés dans ce lot — ils apparaîtront filtrés correctement quand vous les ajouterez.

## Hors scope (à confirmer)

- Création des modules **Bloc opératoire / Fiche anesthésique / Salle de plâtre / Radiologie / Facturation** : non présents dans le projet aujourd'hui. À traiter dans un lot dédié.
- Table SQL `permissions` / `role_permissions` éditable en base : non créée (voir note plus haut).

Dites-moi si je lance, ou si vous voulez ajuster ces deux points.
