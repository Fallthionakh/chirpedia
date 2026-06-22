# Corrections du module Consultation

## 1. Modifier une consultation (terminée ou en cours)

- Dans `src/routes/_authenticated/consultations/$id.tsx`, le bouton **Modifier** est déjà présent mais il n'est probablement pas visible quand la consultation est terminée (et le bouton **Rouvrir** est nécessaire avant modification). On le rend **toujours actif** (terminée comme en cours), avec un libellé clair.
- Ajouter une colonne `modifie_le timestamptz` et `modifie_par uuid` sur `consultations` (migration) ; mise à jour automatique à chaque UPDATE via un trigger `BEFORE UPDATE`.
- Dans `consultations/nouveau.tsx` (mode édition), afficher en en-tête le badge **« Modifié le … »** quand `modifie_le` existe, et envoyer l'`UPDATE` même quand `statut = termine`.
- Sur la fiche `$id.tsx`, afficher la même mention "Modifié le …" sous le titre quand applicable.

## 2. Corriger les formules de délais

Définitions demandées :
- **Délai de consultation** = `date_premiere_consultation − date_survenue`
- **Délai de prise en charge** = `date_premier_soin − date_premiere_consultation`

Modifier :
- `src/routes/_authenticated/consultations/nouveau.tsx` :
  - `delaiPriseEnCharge` : passer de `première → consultation_du_jour` à `première → premier_soin`.
  - Mettre à jour le libellé d'aide « (1ère consultation → premier soin) ».
- `src/routes/_authenticated/consultations/$id.tsx` :
  - `delaiConsult` : passer de `survenue → consultation` à `survenue → première`.
  - `delaiPEC` : passer de `consultation → premier_soin` à `première → premier_soin`.
  - Charger `date_premiere_consultation` dans le `select` (actuellement absent).
- Idem dans le dossier patient (`patients/$id.tsx`) et rapports si le calcul y est utilisé : remplacer toutes les occurrences pour garantir la cohérence (aucune régression sur les autres écrans).

## 3. Permettre d'ajouter une pathologie depuis Diagnostic principal / secondaire

Le composant `DiagnosticsPicker` propose déjà « Ajouter "…" », mais l'INSERT sur `public.pathologies` est actuellement **réservé aux administrateurs** (correction de sécurité précédente). Les secrétaires/médecins ne peuvent donc pas ajouter à la volée.

Migration :
- Ajouter une politique `INSERT` sur `public.pathologies` autorisant les rôles cliniques (`chirurgien`, `medecin_anesthesiste`, `infirmier`, `administrateur`) — pas `secretaire` si vous préférez restreindre (à confirmer si besoin, par défaut on inclut les cliniciens).
- Conserver la politique admin pour UPDATE/DELETE.

UI : le picker fonctionne déjà — vérifier qu'aucun toast d'erreur RLS n'apparaît après la migration.

## 4. Afficher téléphone, âge et sexe du patient dans la consultation

- Étendre `PickedPatient` (dans `PatientPicker.tsx`) avec `sexe`, `date_naissance`, `tranche_age`, `age_valeur`, `age_unite`.
- Charger ces colonnes dans :
  - le picker (`select`),
  - le chargement initial par `patient_id` dans `consultations/nouveau.tsx`,
  - le chargement initial en mode édition.
- Sous la carte « Patient sélectionné » afficher un petit bandeau :
  - **Téléphone** : `telephone_parent`
  - **Âge** : valeur calculée (préférer `age_valeur + age_unite`, sinon dérivé de `date_naissance`, sinon `tranche_age`)
  - **Sexe** : libellé via `sexeLabel()` (`M`, `F`, `Indéterminé`)
- Sur la fiche `$id.tsx`, ajouter ces 3 informations près du nom du patient dans l'en-tête.

## Détails techniques

```text
consultations (migration)
├── + modifie_le      timestamptz
├── + modifie_par     uuid references auth.users
└── trigger BEFORE UPDATE → set modifie_le = now(), modifie_par = auth.uid()

pathologies (migration)
└── + policy INSERT TO authenticated USING/WITH CHECK
       has_role(auth.uid(),'chirurgien'|'medecin_anesthesiste'|'infirmier'|'administrateur')
```

Fichiers modifiés :
- `src/routes/_authenticated/consultations/nouveau.tsx`
- `src/routes/_authenticated/consultations/$id.tsx`
- `src/components/PatientPicker.tsx`
- Nouvelle migration SQL (colonnes + trigger + policy pathologies)
- Pas de changement aux PDF/rapports si les formules y sont déjà absentes (à vérifier rapidement à l'implémentation).

## Question

Souhaitez-vous que les **secrétaires** puissent aussi ajouter des pathologies, ou seulement les rôles cliniques (chirurgien, anesthésiste, infirmier, admin) ? Par défaut je restreins aux cliniques.
