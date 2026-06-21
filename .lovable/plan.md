## Problème

Quand on clique sur **Enregistrer** dans la fenêtre « Visite pré-anesthésique (VPA) », un toast « Erreur » apparaît. La cause : la table `prescriptions` a une contrainte CHECK qui n'autorise que `type IN ('laboratoire','imagerie')`. L'insertion avec `type = 'vpa'` est donc refusée par PostgreSQL, et le message d'erreur (peu lisible) est affiché dans le toast.

La migration précédente a bien ajouté les colonnes `numero_vpa`, `date_vpa`, `decision_vpa`, mais a oublié d'élargir la contrainte CHECK.

## Correctif

1. **Migration SQL** : remplacer la contrainte CHECK de `public.prescriptions.type` pour inclure `'vpa'`.
   ```sql
   ALTER TABLE public.prescriptions DROP CONSTRAINT IF EXISTS prescriptions_type_check;
   ALTER TABLE public.prescriptions
     ADD CONSTRAINT prescriptions_type_check
     CHECK (type IN ('laboratoire','imagerie','vpa'));
   ```

2. **Amélioration du toast** (optionnel mais utile) dans `src/components/PrescriptionDialog.tsx` : afficher le message complet de l'erreur Supabase au lieu du générique « Erreur », pour faciliter le diagnostic des prochains incidents.

Aucun autre changement de code n'est nécessaire — le formulaire VPA est correct ; seule la contrainte DB bloque.