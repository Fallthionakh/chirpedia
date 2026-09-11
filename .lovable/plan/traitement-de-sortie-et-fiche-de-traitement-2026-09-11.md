# Traitement de sortie et fiche de traitement

## 1. Traitement de sortie dans l'exéat

Aujourd'hui « Traitement de sortie » est un simple champ texte libre. Il reprendra le même parcours que la prescription de traitement :

- Dans la fenêtre d'exéat, un bouton « Ajouter un traitement de sortie » ouvre le formulaire de prescription habituel (Médicament, Perfusion, Acte infirmier) avec calcul au poids, dosage, rythme, durée et instructions.
- Les lignes prescrites s'affichent dans une liste récapitulative directement dans la fenêtre d'exéat, avec possibilité de retirer une ligne avant validation.
- Le champ texte libre reste disponible pour les consignes complémentaires (et reste le champ « Circonstances du décès » lorsque le motif est Décès).
- À la validation de l'exéat, les traitements de sortie sont enregistrés et le résumé texte est complété automatiquement à partir des lignes prescrites, pour que l'affichage existant du dossier reste correct.

## 2. Ordonnance de sortie imprimable

- Un bouton « Ordonnance » dans la fenêtre d'exéat et dans la carte Exéat de l'hospitalisation clôturée génère une ordonnance PDF.
- Contenu : en-tête CHIRPED, identité du patient (nom, n° dossier, âge, sexe, téléphone), date de sortie, diagnostic de sortie, tableau des traitements (médicament, dosage, voie/forme, rythme, durée), consignes libres, puis date et emplacement de signature/cachet.
- Actions : visualiser, imprimer et télécharger, comme pour les autres ordonnances de l'application.

## 3. Fiche de traitement dans l'onglet Traitement

- Dans la fenêtre Traitements de l'hospitalisation, ajout d'un troisième onglet « Fiche de traitement » à côté d'Exécuter et Prescrire.
- Cette fiche liste tous les traitements reçus par le patient pendant le séjour : type, produit, dosage (avec poids et dose/kg lorsqu'ils existent), voie et forme, rythme, durée, début, composition des perfusions, relais oral, état (en cours, terminé, suspendu) et prescripteur.
- Chaque traitement peut être déplié pour voir le détail des administrations : prévue le, faite le, par qui, observation, et retard éventuel.
- La fiche est consultable en lecture seule, avec impression et export PDF reprenant la même présentation.

## Détails techniques

- Réutiliser `TraitementPrescriptionForm` (`src/components/TraitementDialog.tsx`) dans `ExeatDialog` de `src/routes/_authenticated/hospitalisations/$id.tsx`, en mode « liste puis enregistrement à la validation ».
- Enregistrer les traitements de sortie dans `traitements` avec le `hospitalisation_id` courant et un marqueur de sortie dans `instructions`/`type`, sans nouvelle colonne ni migration.
- Nouveau module `src/lib/ordonnance-sortie-pdf.ts` basé sur jsPDF + autoTable, dans le style des PDF existants (`prescriptions-pdf.ts`).
- Nouveau composant `src/components/FicheTraitement.tsx` (lecture seule) branché comme onglet dans `TraitementHospitalisationDialog.tsx`, alimenté par `traitements` + `traitement_executions` filtrés sur `deleted_at IS NULL`.
- Aucune modification des droits d'accès ni du parcours de connexion.

## Vérifications

- Prescrire un médicament, une perfusion et un acte depuis l'exéat, puis vérifier la liste et l'enregistrement.
- Générer l'ordonnance avec zéro, une et plusieurs lignes, vérifier lisibilité et impression.
- Vérifier la fiche de traitement sur un séjour avec plusieurs traitements et administrations faites, en retard et suspendues.
- Vérifier l'absence de régression sur l'exéat existant, les hospitalisations clôturées et les mises en observation.
