## Objectif
Simplifier le formulaire **Prescription de kinésithérapie** et transformer *Segment / Zone* en liste déroulante multi-choix, alimentée par une table de régions anatomiques enrichissable.

Portée : uniquement l'onglet `kind === "kine"` du composant `SpecialtyPrescriptionDialog`. Les onglets Plâtre et Dilatation restent inchangés.

## Modifications UI (kine uniquement)

1. **Retirer** de la vue kine :
   - Champ *Indication* (textarea)
   - Champ *Date de réalisation*
   - Champ *Observations* (textarea)
2. **Déplacer** *Date de prescription* tout en haut du formulaire, avant *Diagnostic*.
3. Les champs *Indication*, *Date de réalisation* et *Observations* restent affichés pour **Plâtre** et **Dilatation** (comportement actuel préservé).
4. Ordre final des champs pour kine :
   1. Date de prescription
   2. Diagnostic (avec pré-remplissage existant)
   3. Médecin prescripteur
   4. Type de kinésithérapie
   5. Région anatomique (nouveau combobox multi-choix)
   6. Nombre de séances
   7. Fréquence
   8. Consignes

## Nouveau champ *Région anatomique* (remplace *Segment / Zone*)

- Combobox recherchable, multi-sélection, avec bouton **+ Ajouter « … »** si la saisie ne correspond à aucune entrée.
- Les valeurs sélectionnées s'affichent sous forme de puces retirables au-dessus du champ.
- Chargées depuis une nouvelle table `regions_anatomiques` (source partagée, enrichissable par tout utilisateur autorisé).
- Stockage dans la colonne existante `specialty_prescriptions.segment` sous forme de chaîne (`"Épaule droite, Coude gauche"`) — pas de changement de schéma sur `specialty_prescriptions`. Les prescriptions kine existantes restent lisibles (une seule valeur texte).
- Le PDF (`specialty-prescription-pdf.ts`) affichera la chaîne telle quelle, aucune modif nécessaire.

## Base de données

Nouvelle migration créant :

```sql
CREATE TABLE public.regions_anatomiques (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nom text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.regions_anatomiques TO authenticated;
GRANT ALL ON public.regions_anatomiques TO service_role;
ALTER TABLE public.regions_anatomiques ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Lecture pour utilisateurs authentifiés" ON public.regions_anatomiques FOR SELECT TO authenticated USING (true);
CREATE POLICY "Ajout pour utilisateurs authentifiés" ON public.regions_anatomiques FOR INSERT TO authenticated WITH CHECK (true);
```

Seed avec une liste initiale : Épaule, Bras, Coude, Avant-bras, Poignet, Main, Doigts, Hanche, Cuisse, Genou, Jambe, Cheville, Pied, Orteils, Rachis cervical, Rachis dorsal, Rachis lombaire, Bassin, Thorax, Abdomen (droite/gauche non préfixés — l'utilisateur peut ajouter les variantes latéralisées).

## Fichiers touchés

- `supabase/migrations/<nouveau>.sql` — création + seed table `regions_anatomiques`.
- `src/components/SpecialtyPrescriptionDialog.tsx` — refonte de la branche `kind === "kine"` : ordre des champs, suppression des 3 champs, ajout du combobox multi-select alimenté par `regions_anatomiques`, avec ajout à la volée (`INSERT` puis mise à jour de la liste locale).

## Non-régression

- Plâtre / Dilatation : aucun changement.
- Prescriptions kine existantes (segment mono-valeur) : affichage et édition inchangés — la chaîne est parsée en tokens séparés par `, ` pour la sélection initiale.
- Pré-remplissage du diagnostic depuis la dernière consultation : préservé.
- Enregistrement, impression, téléchargement PDF : inchangés (segment reste text).
