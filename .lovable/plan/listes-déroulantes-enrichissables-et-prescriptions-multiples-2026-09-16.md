# Listes déroulantes enrichissables et prescriptions multiples

## Objectif

Pouvoir ajouter un élément absent d'une liste déroulante, directement depuis la liste, avec un contrôle de ressemblance pour éviter les doublons d'écriture, et pouvoir enregistrer plusieurs prescriptions en une seule fois.

## 1. Ajout dans les listes déroulantes

- Remplacer les listes déroulantes simples par un champ de recherche avec liste filtrée et une action « Ajouter « … » » quand la saisie ne correspond à aucun élément.
- Concerné : molécules proposées, forme, voie d'administration, unités, acte infirmier, produit ajouté à la perfusion, et les autres listes de référence de l'application (types d'intervention, pathologies et groupes, catégories de motif VPA, types de documents, régions anatomiques, examens du catalogue).
- Les listes purement techniques (statuts, fréquences, sexe, unités de temps) restent fermées : elles ne doivent pas accepter d'ajout.

## 2. Contrôle des doublons à l'écriture

- Avant d'enregistrer un nouvel élément, comparer le texte saisi aux éléments existants : accents, majuscules, ponctuation et espaces ignorés, plus une comparaison lettre à lettre tolérant 1 à 2 différences (fautes de frappe, pluriel, tiret).
- Si un élément très proche existe : proposer « Vouliez-vous dire : X ? » avec le choix d'utiliser l'existant ou de créer quand même.
- Si l'élément est identique après normalisation : l'élément existant est réutilisé, sans création.

## 3. Molécules proposées

- Les molécules actuellement figées (Ceftriaxone, Amoxicilline–acide clavulanique, Gentamicine, Paracétamol) deviennent une liste enregistrée, avec leurs bornes de dose et leur nombre de prises.
- L'ajout d'une molécule demande le nom, la dose par kg minimale/maximale (facultatives) et le nombre de prises par jour, puis elle est proposée à tous les prescripteurs.

## 4. Plusieurs prescriptions à la fois

- Dans la prescription du traitement, ajouter un bouton « Ajouter à l'ordonnance » qui empile la prescription en cours dans une liste visible, puis vide le formulaire pour la suivante.
- La liste affiche chaque ligne (nom, dose, rythme, durée) avec possibilité de la retirer.
- Le bouton principal enregistre toutes les lignes en une fois, avec leurs calendriers d'administration, et annonce le nombre de traitements créés.
- Comportement inchangé si une seule prescription est saisie ; même fonctionnement pour le traitement de sortie de l'exéat.

## Détails techniques

- Nouveau composant partagé `CreatableSelect` (recherche, filtrage, création, suggestion de doublon) et utilitaire de similarité basé sur la normalisation existante de `src/lib/smart-search.ts` (distance d'édition bornée déjà présente).
- Migration : table `medicaments_catalogue` (nom, dose_min, dose_max, prises_par_jour) avec GRANT, RLS lecture pour les utilisateurs connectés et insertion réservée aux rôles soignants ; insertion des 4 molécules actuelles.
- `TraitementDialog.tsx` : passage à un état `items[]` de prescriptions préparées, insertion groupée dans `traitements` puis `traitement_executions`, validation appliquée à chaque ligne avant empilement.
- Aucun changement des droits d'accès, de l'authentification ni des traitements déjà enregistrés.

## Vérifications

- Ajout d'un élément inexistant, puis d'une variante proche (accent, faute, pluriel) pour confirmer la suggestion de doublon.
- Prescription de 3 lignes en une validation, contrôle des calendriers générés et de la fiche de traitement.
- Contrôle de non-régression sur consultation, hospitalisation, observation, VPA et exéat.
