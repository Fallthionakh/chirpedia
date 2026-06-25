## Problème

Cliquer sur "VPA (Visite pré-anesthésique)" mène à `/vpa` mais affiche la page 404 globale, alors que la route existe bien dans `routeTree.gen.ts`. J'ai reproduit le bug via Playwright : la console émet `Invariant failed: Expected to find a match below the root match in SPA mode`, puis le routeur retombe sur le `notFoundComponent` racine.

## Cause

Le fichier `src/routes/_authenticated/vpa/index.tsx` exporte deux choses :

```ts
export const Route = createFileRoute("/_authenticated/vpa/")({ ... })
export function StatutBadge(...) { ... }   // ⚠️ export non-route
```

Le code-splitter de TanStack Start s'attend, dans un fichier de route, à un export `Route` unique (avec quelques exports techniques connus). Tout export supplémentaire (ici `StatutBadge`, importé par `vpa/$id.tsx`) casse le découpage du module de route côté client : la route `/_authenticated/vpa/` n'est plus instanciée correctement lors de l'hydratation SPA, d'où l'invariant et le rendu du 404 racine.

À titre de comparaison, `interventions/index.tsx` n'exporte que `Route` et fonctionne sans souci.

## Correctif

1. Créer `src/routes/_authenticated/vpa/_components.tsx` (fichier non-route, donc ignoré par le code-splitter) contenant :
   - la map `STATUT_LABELS`
   - le composant `StatutBadge`
2. Dans `src/routes/_authenticated/vpa/index.tsx` :
   - retirer `export function StatutBadge` et la constante `STATUT_LABELS`
   - importer `StatutBadge` et `STATUT_LABELS` depuis `./_components`
3. Dans `src/routes/_authenticated/vpa/$id.tsx` :
   - remplacer `import { StatutBadge } from "./index"` par `import { StatutBadge } from "./_components"`

## Vérification

Relancer le scénario Playwright : connexion → clic sur "VPA" dans la sidebar → la liste VPA s'affiche, plus de 404, plus d'erreur `Invariant failed` dans la console.

Aucune modification de schéma DB, de RLS ou de logique métier — uniquement une réorganisation de fichiers front pour respecter la contrainte du code-splitter TanStack.
