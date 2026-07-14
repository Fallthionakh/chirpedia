## Objectif

Affiner le flux Consultation → Dossier → Hospitalisation, simplifier le formulaire de nouvelle hospitalisation, et enrichir l'exéat avec des motifs conditionnels.

## 1. Consultation → Dossier patient

Fichier : `src/routes/_authenticated/consultations/nouveau.tsx`
- Après un `Enregistrer` ou `Mettre à jour` réussi (hors cas "Hospitalisé" et "Rendez-vous de suivi" déjà gérés), rediriger automatiquement vers `/patients/$id` (dossier du patient).
- Conserver les branchements existants : `hospitalise` → nouvelle hospitalisation, `rdv_suivi` → ouverture du dialog RDV (après fermeture du dialog, aller au dossier).

## 2. Nouvelle hospitalisation depuis le dossier

Fichier : `src/routes/_authenticated/patients/$id.tsx` (onglet Hospitalisations)
- Le bouton "Nouvelle hospitalisation" navigue vers `/hospitalisations/nouveau?patient_id=<id>` (déjà pré-remplissable via `search.patient_id` existant).
- Vérifier que le `PatientPicker` affiche bien le patient pré-rempli et reste modifiable ou verrouillé selon la logique en place.

## 3. Simplification du formulaire Nouvelle hospitalisation

Fichier : `src/routes/_authenticated/hospitalisations/nouveau.tsx`
- Retirer les champs : `Date de sortie`, `Diagnostic de sortie`, `Devenir du patient`, `Commentaire devenir`.
- Réordonner : afficher le sélecteur **Lit attribué** en premier ; le champ **Service** se pré-remplit automatiquement quand un lit est choisi (le `BedPicker` renvoie déjà `onServiceChange`) et s'affiche **sous** le lit.
- Le service reste éditable si aucun lit n'a été choisi.
- Ces champs restent disponibles côté édition/exéat (page `hospitalisations/$id.tsx`).

## 4. Exéat enrichi (motifs conditionnels)

Fichier : `src/routes/_authenticated/hospitalisations/$id.tsx` (bloc exéat / clôture)
- Remplacer la liste `Devenir` actuelle par une liste **Motif d'exéat** avec les options :
  - Guérison
  - Amélioration
  - État stable
  - Référence → champ texte "Structure / service de référence" (obligatoire)
  - Transfert → champ texte "Destination du transfert" (obligatoire)
  - Sortie contre avis médical → champ texte "Précisions" (obligatoire)
  - Décès → champ texte "Motif du décès" (obligatoire)
  - Rendez-vous → ouvre le `RendezVousDialog` (type consultation, patient pré-rempli) pour créer le RDV de suivi
  - Autres → champ texte libre (obligatoire)
- Stockage : réutiliser les colonnes existantes `devenir` (mapping vers l'enum autorisé) + `devenir_commentaire` pour le complément saisi. Un mapping local traduit "Référence"→`refere`, "Transfert"→`transfere`, "Décès"→`decede`, "Guérison"→`gueri`, "Amélioration"→`ameliore`, "État stable"→`stable`, "Sortie contre avis médical"/"Autres"/"Rendez-vous"→`perdu_de_vue` ou `stable` (à confirmer selon l'enum SQL — sinon migration légère pour ajouter des libellés).
- Validation : bloquer la clôture si le complément requis est vide.

## Points techniques

- Aucune migration nécessaire si l'enum `devenir` couvre les cas ; sinon, une petite migration ajoutera les valeurs manquantes.
- Le `RendezVousDialog` existant est réutilisé tel quel pour l'option "Rendez-vous".
- Aucun changement de permissions.

## Fichiers modifiés

- `src/routes/_authenticated/consultations/nouveau.tsx`
- `src/routes/_authenticated/hospitalisations/nouveau.tsx`
- `src/routes/_authenticated/hospitalisations/$id.tsx`
- (Éventuellement) `src/routes/_authenticated/patients/$id.tsx` pour le bouton "Nouvelle hospitalisation"
