## Objectif
Aligner « Nouvelle hospitalisation » depuis l'onglet Hospitalisations du dossier patient (capture 1) sur le formulaire complet de `/hospitalisations/nouveau` (capture 2), avec le patient pré-rempli.

## Constat
Le dossier patient utilise un mini-formulaire interne (`HospiForm` dans `src/routes/_authenticated/patients/$id.tsx`) contenant encore les anciens champs (Date de sortie, Diagnostic de sortie, Devenir, Commentaire devenir) et sans BedPicker, PatientPicker, PathologieCombobox, ni bouton « Prescrire des examens ». Le formulaire standalone `src/routes/_authenticated/hospitalisations/nouveau.tsx` gère déjà tout cela et accepte `?patient_id=...` pour pré-remplir le patient.

## Approche retenue
Rediriger le bouton « + Nouvelle hospitalisation » du dossier vers la route standalone, avec `patient_id` en search param — ainsi on hérite automatiquement de tous les comportements déjà implémentés (BedPicker auto-remplit le Service, pré-remplissage depuis dernière consultation, blocage doublon actif, PrescriptionDialog, motif, etc.) et il n'y a qu'un seul formulaire à maintenir.

## Changements

### `src/routes/_authenticated/patients/$id.tsx`
- Remplacer le bouton qui déclenche `setAdding(true)` par un `<Link to="/hospitalisations/nouveau" search={{ patient_id }} />` (même style visuel, même icône).
- Supprimer le rendu conditionnel `{adding && <HospiForm ... />}` et le composant local `HospiForm` (devient mort). Nettoyer l'état `adding` associé.
- Après retour sur le dossier (la route standalone redirige déjà vers `/patients/$id?tab=...`), la liste est rafraîchie normalement.

Aucune modification du formulaire standalone n'est nécessaire : il accepte déjà `patient_id` et charge le patient via l'effet existant.

## Résultat attendu
Cliquer sur « + Nouvelle hospitalisation » depuis l'onglet Hospitalisations du dossier ouvre exactement la même interface que « Hospitalisations → Nouvelle hospitalisation », avec le champ Patient déjà pré-rempli au patient courant et non modifiable via recherche (le PatientPicker affiche le patient sélectionné avec la croix pour désélection — comportement standard).
