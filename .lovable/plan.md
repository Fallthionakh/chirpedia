## 1. Base de données

- Étendre `consultation_diagnostics` : ajouter une colonne `type` (`'principal' | 'secondaire'`) pour gérer la multi-sélection des deux niveaux dans la même table.
- Conserver l'ancien champ texte `diagnostic_principal` (compat affichage) mais l'alimenter à partir des pathologies sélectionnées (concat libellés).
- Ajouter un index unique `pathologies.nom` (insensible à la casse) pour faciliter la création à la volée.

## 2. Recherche

- **Liste patients** : étendre la recherche à `telephone_parent` et `telephone_urgence` (en plus de prénom/nom/numéro de dossier).
- **Liste consultations / hospitalisations / interventions** : ajouter un champ de recherche commun par nom, prénom, numéro de dossier (actuel ou ancien) et numéro de téléphone (jointure patient).

## 3. Diagnostics — composant multi-sélection

- Nouveau composant `DiagnosticsPicker` (combobox multi-select) :
  - Affiche la liste des pathologies (groupées par groupe diagnostique).
  - Recherche tapée → filtrage ; si aucune pathologie ne correspond, bouton « Ajouter "xxx" » qui insère dans `pathologies` puis sélectionne.
  - Sélection multiple (chips supprimables).
- Utilisé dans le formulaire de consultation (création + édition) pour **Diagnostic principal** et **Diagnostic secondaire** (2 instances distinctes). À la sauvegarde : delete + insert dans `consultation_diagnostics` avec `type` correspondant.
- L'affichage des consultations existantes utilise désormais les pathologies liées (fallback sur l'ancien texte si vide).

## 4. Page « Nouveau patient »

- Détection de doublons sur `personne_a_contacter` (ilike) **avant** insertion :
  - Si match(s) : afficher un panneau listant chaque patient existant avec bouton **« Choisir »** (réutilise le dossier — redirige vers `/patients/$id`) et un bouton global **« Forcer l'ajout (numéro bis) »** qui ajoute un suffixe `-bis` (incrémental si déjà présent) au numéro de dossier généré.
- En bas du formulaire (après sauvegarde réussie) : boutons **Consultation** et **Hospitalisation** qui redirigent vers les nouvelles pages dédiées pré-remplies avec le patient créé.

## 5. Pages dédiées de création

Nouvelles routes :

- `/_authenticated/consultations/nouveau` — formulaire complet de consultation, sélection patient via picker.
- `/_authenticated/hospitalisations/nouveau` — idem, **pré-remplit** depuis la dernière consultation du patient (motif, diagnostic d'entrée à partir des diagnostics principaux).
- `/_authenticated/interventions/nouveau` — idem, pré-remplit `diagnostic_preop` depuis la dernière consultation.

Sur chacune des listes (`/consultations`, `/hospitalisations`, `/interventions`) :

- Bouton **« Nouvelle … »** en haut, routé vers `/…/nouveau`.
- Champ de recherche (cf. §2).
- Lignes cliquables ouvrant le dossier patient sur l'onglet correspondant.

## 6. Tableau de bord cliquable

- Les 4 cartes (Patients enregistrés, Consultations, Hospitalisations, Interventions) deviennent des `Link` vers `/patients`, `/consultations`, `/hospitalisations`, `/interventions` respectivement.

## 7. Fichiers impactés

- Migration SQL (colonne `type` sur `consultation_diagnostics`, index).
- `src/components/DiagnosticsPicker.tsx` (nouveau).
- `src/components/PatientPicker.tsx` (nouveau — recherche patient réutilisable).
- `src/routes/_authenticated/patients/index.tsx` (recherche élargie).
- `src/routes/_authenticated/patients/nouveau.tsx` (doublons + boutons CTA).
- `src/routes/_authenticated/patients/$id.tsx` (formulaire consultation utilise DiagnosticsPicker + chargement des diagnostics liés).
- `src/routes/_authenticated/consultations.tsx`, `hospitalisations.tsx`, `interventions.tsx` (bouton + recherche).
- `src/routes/_authenticated/consultations/nouveau.tsx`, `hospitalisations/nouveau.tsx`, `interventions/nouveau.tsx` (nouveaux).
- `src/routes/_authenticated/dashboard.tsx` (cartes cliquables).
- `src/lib/medical.ts` (helpers diagnostics).

## Notes

- L'ajout à la volée d'une pathologie se fait en `INSERT … ON CONFLICT (lower(nom)) DO NOTHING RETURNING id` côté client (RLS déjà autorisée pour les utilisateurs authentifiés).
- Le « numéro bis » s'appuie sur le numéro déjà généré par la base — on suffixera côté client après insertion (UPDATE).
- La migration étant un ajout de colonne nullable + un index, elle est non-destructive pour les données existantes.

Confirmez ce plan pour que je l'implémente.
