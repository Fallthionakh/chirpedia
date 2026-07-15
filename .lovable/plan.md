
## Objectif

Enrichir la liste des utilisateurs (Administration › Utilisateurs) avec :
1. Statut **Actif / Inactif**
2. **Date et heure de la dernière connexion**
3. **Durée de la dernière session** (ou cumul du jour)
4. Dans « Modifier » : matrice de permissions **par fonctionnalité** avec choix **Lecture seule / Éditeur / Aucun accès**, qui prime sur le rôle.

---

## 1. Modèle de données (migration SQL)

### a) Table `user_sessions` (traçabilité des connexions)
Colonnes : `id`, `user_id (uuid, fk auth.users)`, `login_at timestamptz`, `last_seen_at timestamptz`, `logout_at timestamptz null`, `duration_seconds int generated`, `ip`, `user_agent`.
- GRANT `SELECT` à `authenticated` (self) et `ALL` à `service_role`.
- RLS : self-select + admin-select via `has_role(auth.uid(),'administrateur')`.
- Index `(user_id, login_at desc)`.

### b) Colonnes ajoutées à `profiles`
- `is_active boolean not null default true`
- `deactivated_at timestamptz null`
- `last_login_at timestamptz null` (dénormalisé pour tri rapide)
- `last_session_seconds int null`

### c) Table `user_feature_permissions`
- `user_id uuid`, `feature_key text`, `access text check in ('none','read','write')`, `updated_at`, `updated_by`.
- PK `(user_id, feature_key)`.
- GRANT + RLS : lecture par l'utilisateur concerné et les admins ; écriture admin only.

### d) Fonction SQL `has_feature_access(_uid, _feature, _min_level)`
- Retourne `true` si une entrée override existe avec le niveau demandé, sinon retombe sur `has_permission` dérivée du rôle (mapping existant dans `src/lib/permissions.ts`).

### e) Trigger de désactivation
- Fonction `is_user_active(uid)` utilisée pour bloquer les server functions sensibles (retourne `Unauthorized` si `is_active = false`).

---

## 2. Suivi de session (côté client + serveur)

- **Server fn `recordLogin`** (`src/lib/sessions.functions.ts`) : appelée dans `src/routes/auth.tsx` après `signInWithPassword` succès ; insère une ligne `user_sessions` et met à jour `profiles.last_login_at`.
- **Server fn `heartbeat`** : appelée toutes les 60 s tant que l'onglet est actif (`useSessionHeartbeat` hook dans `AppLayout.tsx`) → met à jour `last_seen_at`.
- **Server fn `recordLogout`** : appelée dans le `AlertDialog` de déconnexion existant → écrit `logout_at`, `last_session_seconds`.
- Fallback : si pas de logout explicite, la session est considérée close quand `last_seen_at < now() - 5 min` (calcul à la volée dans la vue admin).

---

## 3. Backend administrateur

Étendre `src/lib/admin-users.functions.ts` :
- `listAppUsers` retourne aussi : `is_active`, `last_login_at`, `last_session_seconds`, `current_online` (bool si heartbeat < 2 min).
- `setUserActive({ userId, active })` : bascule `profiles.is_active` + révoque toutes les sessions Supabase Auth de l'utilisateur (`auth.admin.signOut`) quand désactivé.
- `listFeaturePermissions(userId)` et `setFeaturePermissions(userId, entries[])` : remplacent le bloc de permissions.
- Toutes protégées par `assertAdmin`.

---

## 4. Catalogue de fonctionnalités

Nouveau fichier `src/lib/features-catalog.ts` listant chaque fonctionnalité de l'app avec `{ key, label, group }`. Groupes prévus :

- **Patients** : liste, création, modification, dossier complet, suppression
- **Consultations** : liste, création, clôture, suppression
- **Hospitalisations** : liste, création, exeat, suppression
- **VPA** : liste, demande, planification RDV, validation, suppression
- **Interventions & Programme opératoire** : liste, création, rapport opératoire, suppression
- **Rendez-vous / Agenda** : liste, création, tickets, impression groupée
- **Prescriptions & Examens** : création, catalogue
- **Lits** : gestion
- **Rapports** : consultations, hospitalisations, drill-down
- **Corbeille / Suppressions** : consulter, restaurer, purger
- **Administration** : utilisateurs, audit, catégories de motifs, pathologies

Chaque clé sera utilisée à la fois côté UI (guards) et par `has_feature_access` en base.

---

## 5. Interface Administration › Utilisateurs

### Liste
- Colonnes ajoutées :
  - **Statut** : pastille verte « Actif » / grise « Inactif » + indicateur bleu clignotant « En ligne » si heartbeat récent.
  - **Dernière connexion** : `15/07/2026 14:32` avec tooltip « il y a 3 min ».
  - **Durée dernière session** : `1 h 24 min`.
- Nouveau bouton par ligne : **Activer / Désactiver** (icône Power) avec confirmation.

### Dialogue « Modifier »
Ajout d'un onglet **Permissions** à côté des champs actuels (Prénom/Nom/Email/Password/Rôles) :

```text
[ Informations ]  [ Rôles ]  [ Permissions ]

Fonctionnalité                     Aucun   Lecture   Éditeur
── Patients ─────────────────────────────────────────────────
Liste des patients                  ( )     (•)       ( )
Créer un patient                    ( )     ( )       (•)
Dossier complet (PDF)               ( )     (•)       ( )
...
── Consultations ────────────────────────────────────────────
...
[ Réinitialiser aux valeurs du rôle ]   [ Annuler ]  [ Enregistrer ]
```

- Par défaut : valeurs dérivées du rôle (pré-cochées).
- « Réinitialiser aux valeurs du rôle » supprime toutes les entrées `user_feature_permissions` de cet utilisateur.
- Enregistrement en un seul appel `setFeaturePermissions`.

---

## 6. Application des permissions dans l'app

- Hook `useFeatureAccess(featureKey): 'none' | 'read' | 'write'` remplace progressivement les usages actuels de `can()` sur les fonctionnalités listées.
- Composant utilitaire `<RequireFeature feature="..." level="write">` pour masquer/désactiver boutons Créer/Modifier/Supprimer.
- Guards existants (`useIsSecretaire`, `can("admin.users")`) conservés en fallback ; l'override par utilisateur prime.
- Les server fns critiques (create/update/delete) vérifient `has_feature_access` en plus de leur contrôle actuel.

---

## Résumé des fichiers

**Créés**
- `supabase/migrations/<ts>_user_sessions_and_feature_permissions.sql`
- `src/lib/sessions.functions.ts`
- `src/lib/features-catalog.ts`
- `src/hooks/use-feature-access.tsx`
- `src/hooks/use-session-heartbeat.tsx`
- `src/components/RequireFeature.tsx`
- `src/components/FeaturePermissionsMatrix.tsx`

**Modifiés**
- `src/lib/admin-users.functions.ts` (nouveaux champs + fns permissions/activation)
- `src/routes/_authenticated/admin/utilisateurs.tsx` (colonnes, onglets, matrice)
- `src/routes/auth.tsx` (appel `recordLogin`)
- `src/components/AppLayout.tsx` (heartbeat + `recordLogout` à la déconnexion)

---

## Détails techniques (section réservée)

- Timezone : tout stocké en UTC, affichage en `Africa/Kinshasa` via `Intl.DateTimeFormat`.
- Durée : `Intl.RelativeTimeFormat` + helper `formatDuration(seconds)` déjà présent dans `src/lib/utils.ts` (à créer si absent).
- Heartbeat : `visibilitychange` pour pauser quand onglet caché, throttle 60 s.
- Désactivation : `supabaseAdmin.auth.admin.updateUserById(id, { ban_duration: '876000h' })` puis `signOut` pour couper les sessions live.
- Audit : chaque changement de permission ou d'activation loggé via `log_audit` (déjà en place).

---

## Points à confirmer

1. « Durée de connexion » = **durée de la dernière session** ou **cumul du jour** ?
2. Désactiver un utilisateur doit-il **le déconnecter immédiatement** de ses sessions ouvertes ?
3. Pour les admins, faut-il **verrouiller** la matrice (toujours tout en Éditeur) ou la laisser modifiable ?
