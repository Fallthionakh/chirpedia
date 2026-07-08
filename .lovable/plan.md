## Objectif
Compléter le formulaire *Nouvelle consultation* pour :
1. **Auto-remplissage systématique** des trois dates de parcours pour un ancien patient.
2. **Ajout du statut « Hospitalisé »** dans le sélecteur *Statut de la consultation*.

## Détails

### 1. Auto-remplissage des dates (ancien patient)
Fichier : `src/routes/_authenticated/consultations/nouveau.tsx`

La logique existe déjà mais recopie uniquement depuis la **dernière** consultation. On la renforce pour garantir un remplissage complet quand le patient a un historique :
- Récupérer, en plus de la dernière consultation, la **première occurrence non nulle** de chacun des trois champs (`date_premiere_consultation`, `date_survenue`, `date_premier_soin`) parmi tout l'historique du patient (requête `.not("<col>", "is", null).order("date_consultation", asc).limit(1)` pour chaque champ, en parallèle).
- Pré-remplir chaque champ vide du formulaire avec la valeur trouvée (fallback : date de la dernière consultation pour *date_premiere_consultation* si aucune valeur n'existe).
- Ne jamais écraser une saisie déjà faite par l'utilisateur.
- Afficher un petit indicateur discret « Pré-rempli depuis l'historique » sous les champs concernés (texte gris `text-xs`).

### 2. Statut « Hospitalisé »
Fichier : `src/routes/_authenticated/consultations/nouveau.tsx` (et vérification côté détail `consultations/$id.tsx` pour l'affichage libellé).

- Ajouter l'option `<option value="hospitalise">Hospitalisé</option>` dans le `<select>` du statut.
- Étendre le type local `statut` à `"en_cours" | "termine" | "arrive_decede" | "hospitalise"`.
- **Contrainte DB** : la colonne `consultations.statut` possède un CHECK constraint (`consultations_statut_check`) qui refuse actuellement `hospitalise`. Migration nécessaire pour élargir la contrainte aux quatre valeurs autorisées.
- Mettre à jour le libellé d'affichage dans les listes/détails de consultation si un mapping existe.

### 3. Régression / droits
Aucun changement de permission. Aucun autre module modifié. Les autres statuts et flux existants restent intacts (notamment le workflow « Devenir → Hospitalisé » distinct qui redirige vers la création d'une hospitalisation).

## Fichiers touchés
- `supabase/migrations/…_consultations_statut_hospitalise.sql` (nouvelle migration : ALTER CHECK)
- `src/routes/_authenticated/consultations/nouveau.tsx`
- `src/routes/_authenticated/consultations/$id.tsx` (libellé statut si nécessaire)
- `src/routes/_authenticated/consultations/index.tsx` (libellé/filtre si nécessaire)

## Tests
- Nouveau patient → aucun pré-remplissage, comportement inchangé.
- Ancien patient avec dates historiques partielles → les trois champs se remplissent, valeurs déjà saisies non écrasées.
- Sélection du statut *Hospitalisé* → enregistrement OK, pas d'erreur 23514.
- Autres statuts existants → toujours fonctionnels.
