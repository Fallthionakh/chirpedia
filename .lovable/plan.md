## Objectif

1. Sur une VPA marquée **Inapte**, permettre à l'anesthésiste soit de **clôturer la demande**, soit de **fixer un nouveau RDV** pour poursuivre la VPA. Ajouter des **alertes J-3 / J-2 / jour J** pour les patients ayant un RDV VPA à venir.
2. Ajouter un bouton **Traitement** dans l'onglet Décision de la VPA, qui ouvre la même interface (onglets « Exécuter / Prescrire ») que dans l'hospitalisation.

---

## 1. Inapte → clôturer ou reprogrammer

Fichier : `src/routes/_authenticated/vpa/$id.tsx` (composant `DecisionTab`).

Après enregistrement d'une décision **Inapte** (`vpa.decision === "non_validee"`), afficher un encart rose sous la zone d'actions avec deux boutons :

- **Clôturer la demande** → `save({ statut: "annulee" }, "Demande clôturée")` puis retour à la liste VPA.
- **Fixer un nouveau RDV pour poursuivre la VPA** → ouvre une petite modale (date + heure) qui applique :
  ```
  {
    decision: null, motif: null, motif_categorie: null,
    rdv_date, rdv_heure, rdv_statut: "fixe",
    nouvelle_date_proposee: null,
    date_realisation_vpa: null,
  }
  ```
  Le trigger `vpa_compute_statut` remettra automatiquement `statut = 'rdv_fixe'`, et la ligne réintègre le flux normal.

Aucune migration nécessaire (colonnes existantes).

## 2. Alertes RDV VPA imminent (J-3, J-2, J-0)

Fichier : `src/routes/_authenticated/vpa/index.tsx`.

- Calculer `daysUntil = date(rdv_date) - aujourd'hui` pour toute ligne avec `rdv_date` non nul et sans décision finale (`statut` ∈ `rdv_fixe`, `en_attente`, `demande`).
- Ajouter une **pastille d'alerte** dans la ligne :
  - `daysUntil === 0` → pastille rouge « RDV aujourd'hui »
  - `daysUntil === 2` → pastille orange « RDV dans 2 j »
  - `daysUntil === 3` → pastille ambre « RDV dans 3 j »
- Ajouter en haut de la page, au-dessus de l'agenda, un **bandeau récapitulatif** listant les patients concernés (`X RDV VPA à J-3, Y à J-2, Z aujourd'hui`), cliquable pour filtrer la liste sur ces échéances.

Purement front — aucun changement SQL.

## 3. Bouton Traitement dans la décision VPA

Fichier : `src/routes/_authenticated/vpa/$id.tsx` (`DecisionTab`) + petit composant réutilisable.

- Adapter `src/components/SurveillanceTraitements.tsx` pour rendre `hospitalisationId` optionnel : quand il est absent, la requête filtre uniquement sur `patient_id` (les traitements prescrits en contexte VPA sont enregistrés avec `hospitalisation_id = null`, ce que `TraitementPrescriptionForm` fait déjà).
- Créer `src/components/TraitementVpaDialog.tsx`, jumeau de `TraitementHospitalisationDialog` : mêmes onglets **Exécuter** / **Prescrire**, mais sans `hospitalisationId`. Titre : « Traitements — {patient} (VPA) ».
- Dans `DecisionTab`, ajouter un bouton **« Traitement »** (icône `Pill`) à côté de « Enregistrer la décision ». Clic → ouvre `TraitementVpaDialog`.

## Détails techniques

- Type `Vpa` reste `any`, aucun changement de schéma.
- La modale « Nouveau RDV » réutilise le même style compact que `RdvDialog` existant dans `vpa/index.tsx` mais reste locale au fichier `$id.tsx` pour éviter d'exporter un nouveau composant global.
- Les couleurs des pastilles J-3 / J-2 / J-0 utilisent les tokens Tailwind (`amber-*`, `orange-*`, `rose-*`) déjà présents dans le module VPA.
- Aucune nouvelle table, aucune nouvelle colonne, aucune migration.

## Hors périmètre

- Notifications email/push : non demandées, on reste sur des alertes visuelles dans l'app.
- Traitement lié directement à une VPA (colonne `vpa_id`) : les prescriptions restent rattachées au patient (`hospitalisation_id = null`), comme aujourd'hui pour les consultations.