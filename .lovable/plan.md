## Objectif

Donner à la **Secrétaire** l'accès au **Programme opératoire** et à la page **Interventions**, mais uniquement pour :
- consulter la liste du programme opératoire,
- programmer / reprogrammer une intervention,
- **sans redirection vers le dossier patient** quand elle clique sur un nom.

## Étapes

### 1. Permissions (`src/lib/permissions.ts`)
Ajouter au rôle `secretaire` :
- `programme.read`, `programme.write`
- `interventions.read`

Effet : les entrées de menu **Programme opératoire** et **Interventions** apparaissent dans la barre latérale pour la secrétaire (elles sont déjà gaterisées via `perm` dans `AppLayout.tsx`).

### 2. Page Interventions (`src/routes/_authenticated/interventions/index.tsx`)
Utiliser `useIsSecretaire()` pour adapter l'UI :

- **En-tête**
  - Masquer le bouton **« Nouvelle intervention »** (le bouton **« Programmer »** reste visible).
- **Onglets**
  - Masquer l'onglet **« Interventions réalisées »** et forcer `tab = "programme"`.
- **Tableau du programme (`ProgrammeSection`)**
  - Colonne *Patient* : afficher le nom en texte simple (pas de `<Link>` vers `/patients/$id`), pour rester sur la page.
  - Colonne *Actions* : conserver **Voir**, **PDF individuel**, **Modifier**, **Reprogrammer**. Masquer **Marquer effectué** et **Annuler** (actions médicales / de clôture, hors périmètre secrétaire).

### 3. Vérification rapide
- Se connecter comme secrétaire : les entrées de menu apparaissent.
- La page `/interventions` s'ouvre sur l'onglet programme, sans bouton *Nouvelle intervention* ni onglet *Réalisées*.
- Clic sur un nom de patient : aucune navigation.
- Bouton *Programmer* et actions *Modifier / Reprogrammer* opérationnels.

## Détails techniques

- Aucun changement de schéma DB. Les RLS actuelles de `programmation_interventions` autorisent déjà les rôles authentifiés (à confirmer visuellement à l'exécution ; sinon on ajustera dans un second temps).
- Le gate d'UI utilise `useIsSecretaire()` (helper existant dans `src/hooks/use-role.tsx`).
- Le rôle `administrateur` n'est pas impacté (conserve tout via `ALL`).
