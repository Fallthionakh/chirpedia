# Référentiel de comptes rendus opératoires

## Documents reçus
- Le fichier de consignes décrit le parcours de rédaction et les protections médicales attendues.
- Le fichier Excel remplace le JSON mentionné : **1 344 extractions**, **345 indications distinctes** et **514 regroupements contextualisés**.
- Certaines catégories contiennent des noms de fichiers ou des informations patient ; certaines propositions contiennent plusieurs temps opératoires. Ces lignes nécessitent une revue avant toute validation.

## Ce qui sera construit

### 1. Import historique indépendant
- Importer les 1 344 extractions dans un référentiel distinct des dossiers patients et des comptes rendus enregistrés.
- Conserver séparément catégorie, diagnostic, indication, exploration, geste, abord et qualité d’extraction.
- Marquer toutes les références importées **À vérifier — non validées médicalement**. Aucune ne sera proposée au chirurgien avant validation.
- Conserver l’origine, une version initiale et une copie historique protégée. Les noms de fichiers pouvant identifier des patients ne seront pas affichés dans les propositions de rédaction.
- Ne pas utiliser la bibliothèque agrégée comme un texte à insérer : chaque variante historique restera identifiable séparément.

### 2. Écran « Référentiel CRO »
- Ajouter une entrée sous **Référentiels**, avec recherche multicritère, filtres catégorie/diagnostic/indication/statut et pagination de 15 lignes.
- Permettre aux administrateurs et chirurgiens de corriger les textes et intitulés, ajouter des modèles et valider médicalement les références.
- Permettre de rattacher plusieurs libellés synonymes à un intitulé commun, sans supprimer les sources ni réécrire les diagnostics des patients.
- Après une modification d’un modèle validé, demander une nouvelle validation avant qu’il soit proposé.
- Afficher l’historique des versions, les auteurs et les dates de modification et de validation.

### 3. Propositions dans l’intervention
- À chaque temps : **Diagnostic → catégorie → indication(s) recherchables → explorations proposées → gestes proposés**.
- Garder distincts les types d’intervention, qui déterminent les temps, et les indications multiples d’un même temps.
- Ne montrer que les références validées correspondant aux filtres. Ne pas élargir silencieusement la recherche si aucun modèle ne correspond.
- Afficher les explorations et gestes séparément, avec sélection explicite, aperçu et possibilité de réordonner les textes sélectionnés.
- Demander confirmation avant d’appliquer les textes sélectionnés, notamment lorsqu’un champ est déjà renseigné ; proposer ajout ou remplacement.
- Les champs restent entièrement modifiables. Choisir un diagnostic, une indication ou un type n’insérera plus automatiquement de constatation historique.
- Conserver les contenus déjà saisis et ceux des interventions existantes. Les données d’examen préopératoire ne seront pas transformées en exploration peropératoire.

### 4. Validation et compte rendu final
- Demander une validation explicite du chirurgien avant l’enregistrement final ou l’export d’un nouveau CRO.
- Conserver les exports Word et PDF communs au dossier patient, y compris les comptes rendus regroupant plusieurs temps.
- Mettre à jour les guides Aide pour l’administration du référentiel et la rédaction à partir des propositions.

## Détails techniques
- Tables additives pour les références, leurs versions et les alias ; import idempotent afin qu’une réimportation du même fichier ne crée pas de doublons.
- Accès protégés côté base : rédaction pour les rôles déjà autorisés à intervenir ; gestion et validation réservées aux administrateurs et chirurgiens. La secrétaire conserve ses droits existants d’ajout de types, sans droit de validation médicale.
- Une modification crée une version et retire la validation courante ; les anciennes versions et les sources restent conservées.
- Filtrage partagé et textes proposés séparés de l’état du formulaire jusqu’à confirmation ; aucune modification automatique des CRO historiques.
- Aucun appel IA nécessaire pour cet import et ces propositions : **aucune consommation de crédits IA**.

## Vérifications
- Tester l’exclusion des références non validées, la révocation après modification et les droits de validation.
- Tester indications multiples, filtres combinés, synonymes et réimportation sans doublons.
- Vérifier qu’un choix ne modifie aucun champ avant confirmation et que les données déjà renseignées restent intactes.
- Vérifier dans l’application un parcours complet : correction/validation d’une référence, sélection dans un formulaire, modification du texte et aperçu du CRO.
- Vérifier les exports Word/PDF et l’affichage sur ordinateur et téléphone, sans modifier de dossier patient réel pour les essais.