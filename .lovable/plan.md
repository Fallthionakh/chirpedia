## Problème

Dans le dialogue **Programmer une intervention** (`src/routes/_authenticated/interventions/index.tsx`, composant `ProgrammerDialog`), quand on change de patient dans le sélecteur, les champs pré-remplis depuis la VPA (Diagnostic, Type d'intervention, N° VPA, Date VPA, Responsable VPA) **ne sont pas mis à jour** : ils gardent les valeurs du patient précédent.

Cause : l'effet de pré-remplissage utilise `setXxx((v) => v || newVal)` — il n'écrase jamais une valeur déjà présente. Résultat : après un premier patient, tout changement laisse les anciennes infos.

## Correctif (uniquement en mode création, pas en édition d'une programmation existante)

Dans `ProgrammerDialog` :

1. **Réinitialiser les champs dépendants du patient dès que `patient` change** (avant le fetch VPA) :
   - Vider `diagnostic`, `type`, `numeroVpa`, `dateVpa`, `responsableVpa`, et `prefilled`.
   - Si `patient` devient `null` (bouton ✕ / annulation de sélection), s'arrêter là — les champs restent vides prêts pour le prochain choix.

2. **Remplacer `setXxx((v) => v || val)` par une affectation directe** dans l'effet d'auto-remplissage VPA + fallback consultation, pour que chaque nouveau patient impose ses propres valeurs.

3. Conserver le garde `if (initial) return;` : en édition d'une programmation existante, on ne veut pas écraser ce que l'utilisateur a saisi.

Aucun changement d'UI, de schéma, ou de logique métier au-delà de ce comportement de synchronisation.

### Fichier touché
- `src/routes/_authenticated/interventions/index.tsx` (composant `ProgrammerDialog`, ~lignes 566–610)
