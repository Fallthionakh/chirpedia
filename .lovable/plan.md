# Accès aux rapports pour le profil Infirmier

Objectif : permettre aux comptes « Infirmier(ère) » d'ouvrir et d'utiliser la rubrique Rapports, en lecture seule.

## Ce que verra l'infirmier

- La section **Rapports** apparaît dans le menu de gauche avec : Rapport consultations, Rapport hospitalisations, Rapport mises en observation, Rapport interventions.
- La section **Archives** (Rapport archives) reste réservée aux profils qui l'ont déjà — elle n'est pas ouverte à l'infirmier.
- Accès strictement en lecture : consultation des chiffres, filtres par période et exports (Excel, CSV, PDF). Aucune création, modification ou suppression n'est ajoutée.

## Pourquoi il faut aussi une modification côté base

Aujourd'hui, l'infirmier peut lire les hospitalisations mais pas les consultations ni les interventions. Sans ouverture de ces lectures, les rapports correspondants s'afficheraient vides. On ajoute donc une autorisation de lecture (uniquement lecture) sur ces deux ensembles de données pour ce profil.

## Détails techniques

- `src/lib/permissions.ts` : ajouter `rapports.view`, `consultations.read` et `interventions.read` au tableau `ROLE_PERMISSIONS.infirmier` ; mettre à jour `ROLE_DESCRIPTIONS.infirmier` (mention « rapports en lecture »).
- Migration : recréer les politiques de lecture `consultations_select` et `interv_select` en ajoutant `'infirmier'` à la liste de rôles de `has_any_role(...)`. Aucune politique d'écriture n'est modifiée.
- L'entrée « Rapport archives » du menu utilise `rapports.view` ; pour qu'elle ne s'affiche pas pour l'infirmier, elle basculera sur `archives.read` (permission déjà détenue par les profils Archiviste, SSI et Administrateur).

## Vérifications

- Connexion avec un compte infirmier : la section Rapports est visible, les quatre rapports affichent des données et les exports fonctionnent.
- Les profils existants (administrateur, chirurgien, archiviste, SSI, secrétaire) conservent exactement le même périmètre.
