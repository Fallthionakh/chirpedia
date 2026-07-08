## Objectif

Uniformiser le **pré-remplissage du diagnostic** partout où il est demandé (à partir du diagnostic principal de la **dernière consultation** du patient), simplifier la demande de **VPA**, et transformer le champ **Intervention prévue** en liste déroulante ajoutable.

## 1. Pré-remplissage automatique du diagnostic

Règle générique : dès qu'un patient est sélectionné dans un formulaire/dialog qui demande un diagnostic, si le champ est vide, chercher `consultations.diagnostic_principal` de la dernière consultation (`order date_consultation desc, limit 1`) du patient et l'utiliser comme valeur par défaut. Ne jamais écraser une saisie utilisateur ni une valeur déjà fournie par une source plus spécifique (ex : VPA validée).

Fichiers concernés :

- **`src/components/PrescriptionDialog.tsx`** (branche VPA) : à l'ouverture, si `diagnosticPrincipal` prop est vide, fetch la dernière consultation du patient et alimenter `vpaDiagnostic`.
- **`src/components/SpecialtyPrescriptionDialog.tsx`** : si la prop `diagnostic` est vide/absente (cas de l'appel depuis `patients/$id.tsx`), même fallback sur la dernière consultation lors du `open`.
- **`src/routes/_authenticated/interventions/index.tsx`** (ProgrammerDialog) : le fallback existe déjà via VPA validée ; ajouter un second fallback vers la dernière consultation si aucune VPA n'apporte de diagnostic.
- **`src/routes/_authenticated/interventions/nouveau.tsx`** : déjà fait (VPA → dernière consultation). Vérifier / conserver.
- **`src/routes/_authenticated/hospitalisations/nouveau.tsx`** : ajouter le pré-remplissage de `diagnostic_entree` depuis la dernière consultation du patient sélectionné (sans écraser une valeur pré-existante venant de l'URL ou de la saisie).

Indicateur discret « Pré-rempli depuis la dernière consultation » sous le champ, comme déjà fait pour les dates de consultation.

## 2. VPA — Nettoyage du formulaire dans « Prescrire un examen »

Fichier : **`src/components/PrescriptionDialog.tsx`** (branche `type === "vpa"`).

- **Supprimer** le champ *N° VPA (optionnel)* (input + state `numeroVpa`). Retirer aussi l'envoi de `numero_vpa` dans le payload d'insertion `vpa_requests` (rester à `null` par défaut ; la valeur restera pilotée par le module Intervention).
- **Pré-remplir automatiquement** le champ *Diagnostic* : (a) prop `diagnosticPrincipal` si fournie, (b) sinon dernière consultation du patient (cf. §1).
- Réorganiser la grille (2 colonnes au lieu de 3 sur la première ligne : Date de la demande + Niveau d'urgence) après retrait du N° VPA.

Aucune migration DB : `vpa_requests.numero_vpa` reste dans le schéma (utilisé par d'autres modules), simplement plus rempli depuis ce formulaire.

## 3. Intervention prévue — Liste déroulante ajoutable

Fichier : **`src/components/PrescriptionDialog.tsx`** (branche VPA, champ `vpaInterventionPrevue`).

Aujourd'hui : `<input>` texte libre. Cible : combobox du même style que le sélecteur *Type d'intervention* de `interventions/index.tsx` (recherche + liste déroulante + bouton « + Ajouter … » qui persiste la valeur).

Approche : réutiliser la table existante **`types_interventions`** (déjà source de vérité pour le module Intervention, cohérence naturelle avec le workflow VPA → Programme opératoire).

- Charger `select nom from types_interventions order by nom` à l'ouverture de la branche VPA.
- Remplacer l'`<input>` par un composant combobox local (calqué sur celui d'`interventions/index.tsx`) : champ recherchable, liste filtrée, bouton `+ Ajouter « … »` qui insère dans `types_interventions` puis sélectionne la valeur.
- Conserver la validation « Intervention prévue * requise » à l'enregistrement.

Optionnel refactor : extraire le combobox dans `src/components/TypeInterventionCombobox.tsx` réutilisable, et l'utiliser aussi dans `interventions/index.tsx`. À faire seulement si l'édition reste simple ; sinon dupliquer le pattern localement.

## Régression / droits

- Aucun changement de droits ni de policies RLS.
- Aucun autre module modifié.
- Anciennes valeurs `numero_vpa` déjà saisies via ce dialog restent en base.
- Le workflow N° VPA côté module Intervention (`ProgrammerDialog`) reste inchangé.

## Tests manuels

- Ouvrir « Prescrire des examens » depuis une consultation d'un patient ayant un historique → onglet VPA : champ *Diagnostic* pré-rempli ; champ *N° VPA* absent ; *Intervention prévue* propose la liste avec bouton d'ajout.
- Depuis `patients/$id.tsx` : ouverture d'une prescription de spécialité → diagnostic pré-rempli depuis la dernière consultation.
- Hospitalisation nouvelle : sélection d'un patient avec historique → `Diagnostic d'entrée` pré-rempli, non écrasé si l'URL fournit déjà un diagnostic.
- Programmation d'intervention sans VPA renseignant le diagnostic → fallback dernière consultation.
- Nouveau patient (pas d'historique) → aucun pré-remplissage, comportement identique à aujourd'hui.
- Ajout d'un nouveau type via le combobox VPA → réapparaît immédiatement dans le module Intervention (même source).
