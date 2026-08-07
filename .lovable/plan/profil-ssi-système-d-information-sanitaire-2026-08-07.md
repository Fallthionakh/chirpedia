# Profil SSI (Système d'Information Sanitaire)

Créer un nouveau profil « SSI » qui n'accède qu'aux rapports et aux archives, avec exports Excel / CSV / PDF sur la période choisie.

## Ce que verra un utilisateur SSI

Menu latéral réduit à deux sections uniquement :

- **Rapports** : Rapport consultations, Rapport hospitalisations, Rapport mises en observation
- **Archives** : Registre des archives, Rapport archives

Aucun accès au tableau de bord, aux patients, aux soins, au bloc, aux référentiels ni à l'administration. Toute tentative d'ouvrir une autre page renvoie vers le premier rapport. Accès strictement en lecture (aucune création, modification ou suppression).

## Exports par période

Sur chaque rapport concerné (consultations, hospitalisations, mises en observation, rapport archives), une barre d'export unifiée avec trois boutons : **Excel (.xlsx)**, **CSV**, **PDF**. L'export reprend exactement la période et les filtres affichés à l'écran, et le nom du fichier inclut les dates.

Le registre des archives conserve ses exports Excel/PDF existants, complétés par le CSV.

## Création du compte

Le rôle « SSI » apparaîtra dans la liste des rôles de la page Administration → Utilisateurs : il suffira de créer l'utilisateur (email, mot de passe, prénom, nom) et de cocher SSI. La matrice de permissions se pré-remplira automatiquement en lecture seule sur les rapports et archives.

Je peux aussi créer directement un premier compte SSI si vous me donnez l'email souhaité (le mot de passe initial sera généré et affiché une fois).

## Détails techniques

- Migration : ajout de la valeur `ssi` à l'énum `app_role`.
- `src/lib/permissions.ts` : ajout du rôle, libellé, description ; nouvelle permission `archives.read` (remplaçant `patients.read` pour l'entrée « Registre des archives » du menu) ; jeu de permissions SSI = `rapports.view` + `archives.read` uniquement.
- `src/components/AppLayout.tsx` : entrée « Registre des archives » basculée sur `archives.read` ; redirection par défaut vers `/rapports/consultations` quand `dashboard.view` est absent.
- RLS : politiques de lecture sur `consultations`, `hospitalisations`, `patients`, `archives_consultations`, `pathologies`, `groupes_diagnostiques` élargies au rôle `ssi` (lecture seule, aucune politique d'écriture).
- Nouveau module `src/lib/rapports-export.ts` : fonctions communes `exportXlsx`, `exportCsv`, `exportPdf` (xlsx + jspdf/jspdf-autotable déjà installés), réutilisées par les rapports consultations, hospitalisations/observations et archives.
