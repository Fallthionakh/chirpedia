# Prescripteur, exécutant, ordonnance PDF et onglet Résumé

## 1. Qui prescrit, qui exécute

- Dans le formulaire de prescription (traitements, perfusions, actes, prescriptions labo/imagerie et spécialités) : un champ **Prescripteur** à remplir, pré-rempli avec le nom de la personne connectée et modifiable (par exemple quand on saisit pour un confrère).
- Dans la fenêtre d'exécution d'une administration (marquer comme faite, régulariser un retard) : un champ **Exécutant** à remplir, lui aussi pré-rempli avec la personne connectée et modifiable.
- Ces deux noms sont obligatoires pour valider.

## 2. Affichage des auteurs partout

Le prescripteur et l'exécutant apparaissent :

- dans le tableau de contrôle des traitements (colonne dédiée) ;
- dans la chronologie et la fiche détaillée d'une administration ;
- dans la fiche de traitement imprimable et l'ordonnance de sortie ;
- dans les listes de prescriptions du dossier patient ;
- dans le nouveau résumé patient.

Quand un nom saisi manque (anciens enregistrements), on retombe sur le nom du compte qui a créé la ligne.

## 3. Ordonnance PDF dès la prescription

Après avoir enregistré une prescription (une seule ou toute une ordonnance empilée), une fenêtre de confirmation propose **Télécharger l'ordonnance (PDF)** et **Imprimer**. L'ordonnance reprend : en-tête du service, identité du patient, date, poids utilisé, chaque ligne prescrite (médicament, forme, voie, dosage, rythme, durée, instructions), les consignes libres, puis le nom du prescripteur et un emplacement signature/cachet. Le même bouton reste accessible depuis la liste des traitements pour rééditer une ordonnance déjà saisie.

## 4. Onglet « Résumé » du dossier patient

Nouvel onglet **Résumé**, placé en premier après « Informations », qui rassemble tout le parcours du patient sur une seule page :

- **Bandeau de synthèse** : âge, poids le plus récent, diagnostics retenus, statut en cours (hospitalisé, en observation, programmé…), compteurs cliquables (consultations, hospitalisations, VPA, interventions, examens, prescriptions, traitements).
- **Frise chronologique** : tous les événements du dossier dans l'ordre du temps, groupés par mois, chaque carte indiquant la date, le type d'événement (pastille de couleur), l'essentiel du contenu et **l'auteur**. Sont repris : consultations (motif, diagnostic, conduite à tenir), hospitalisations (entrée/sortie, service, lit, diagnostics, devenir), VPA (décision, anesthésiste), programmations et interventions (type, chirurgien, compte rendu), examens et actes demandés avec leurs résultats et fichiers, prescriptions labo/imagerie/spécialités, traitements prescrits et leurs administrations (à l'heure, en retard, rattrapée, non administrée).
- **Filtres** par type d'événement et par période, plus une recherche libre.
- **Export** : bouton « Résumé PDF » et « Excel » reprenant exactement ce qui est affiché à l'écran.
- Chaque carte est cliquable et renvoie vers la fiche correspondante.

Style aligné sur le reste de l'application (cartes, pastilles d'état, mode sombre), lecture confortable sur mobile.

## Détails techniques

- Migration : `traitements.prescripteur_nom` (text), `traitement_executions.executant_nom` (text), `prescriptions.prescripteur_nom` (text). Aucune donnée existante modifiée ; affichage de repli via `staff_names(cree_par)` / `done_by`.
- `TraitementDialog.tsx` : champ prescripteur, propagation dans `buildPrescription`/`persist`, écran de fin avec téléchargement/impression.
- `SurveillanceTraitements.tsx` (ExecutionDialog + LateExecutionDialog) : champ exécutant enregistré avec `done_at`/régularisation.
- Nouveau `src/lib/ordonnance-pdf.ts` (jsPDF + autotable) réutilisant les helpers de `ordonnance-sortie-pdf.ts` ; branché aussi sur la fiche de traitement.
- Nouveau `src/components/patient/ResumeTab.tsx` + ajout de l'onglet dans `src/routes/_authenticated/patients/$id.tsx` (type `Tab`, compteurs, rendu) ; requêtes groupées en parallèle avec `deleted_at is null`.
- Export PDF du résumé appuyé sur `src/lib/dossier-complet-pdf.ts` enrichi des traitements, administrations et auteurs.
