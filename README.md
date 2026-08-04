# CHIRPED: Pediatric Surgery Management

Application de Gestion de la Chirurgie Pédiatrique appelé CHIRPED

Créer une application web complète de gestion des patients du service de Chirurgie Pédiatrique avec React, Supabase, Tailwind CSS et shadcn/ui.

Objectif général

L'application doit permettre :

L'enregistrement des patients.

La gestion des consultations.

La gestion des hospitalisations.

La gestion des interventions chirurgicales.

Le suivi post-opératoire.

La gestion des rendez-vous.

La production automatique des rapports statistiques mensuels.

L'exportation des données vers Excel et PDF.

L'interface doit être entièrement en français.

MODULE PATIENT

Créer une fiche patient contenant :

Informations administratives

Numéro de dossier (généré automatiquement)

Champ pour saisir l'ancien numéro de dossier issu des document physiques anciens

Date d'enregistrement

Prénom

Nom

Sexe

Date de naissance

Âge calculé automatiquement

Adresse

Téléphone parent/tuteur

Personne à contacter

Téléphone urgence

Couverture médicale

Structure de référence

Référé par un poste de santé

Référé par un centre de santé

Référé par un hôpital

Venu de lui-même

Antécédents

Créer une section dédiée :

Antécédents personnels

Médicaux

Chirurgicaux

Allergiques

Médicamenteux

Antécédents familiaux

Malformations

Pathologies héréditaires

Autres

MODULE CONSULTATION

Créer un formulaire consultation comprenant :

Motif de consultation

Plaintes et symptômes

Examen clinique

Diagnostic principal

Diagnostics associés

Un patient peut avoir plusieurs diagnostics associés.

Créer :

Diagnostic principal

Diagnostics multiples associés

Groupe diagnostique

Liste  et possibilité d'ajouter un nouveau

Malformations congénitales

Pathologies digestives

Pathologies urologiques

Pathologies néonatales

Traumatismes

Brûlures

Tumeurs

Infections chirurgicales

Pathologies ORL chirurgicales

Autres

PATHOLOGIES DE CHIRURGIE PÉDIATRIQUE

Créer une table référentielle comprenant et la possibilité d'ajouter nouveau :

Malformations congénitales

Hernie ombilicale

Hernie inguinale

Hydrocèle

Cryptorchidie

Hypospadias

Fente labiale

Fente palatine

Atrésie de l'œsophage

Malformation anorectale

Omphalocèle

Gastroschisis

Pathologies digestives

Invagination intestinale aiguë

Occlusion intestinale

Appendicite aiguë

Péritonite

Volvulus

Sténose hypertrophique du pylore

Reflux gastro-œsophagien compliqué

Pathologies urologiques

Phimosis

Paraphimosis

Torsion testiculaire

Infection urinaire compliquée

Reflux vésico-urétéral

Traumatismes

Fractures

Plaies

Traumatismes abdominaux

Traumatismes thoraciques

Traumatismes crâniens

Brûlures

Brûlure 1er degré

Brûlure 2e degré

Brûlure 3e degré

Tumeurs

Tumeur rénale

Tumeur abdominale

Tumeur des parties molles

MODULE PARACLINIQUE

Créer une section examens complémentaires avec possibilité de charger des documents et photos.

Radiologie

Examen demandé

Date

Compte rendu

Echographie

Type d'échographie

Conclusion

Scanner (TDM)

Examen

Conclusion

IRM

Examen

Conclusion

Autres examens

TOGD

Lavement aux hydrosolubles

Endoscopie digestive

Scintigraphie

Autres

Chaque examen doit comporter :

Date

Résultat

Conclusion

Fichier PDF joint

MODULE HOSPITALISATION

Créer :

Date d'entrée

Date de sortie

Motif d'hospitalisation

Diagnostic d'entrée

Diagnostic de sortie

Service

Lit attribué

MODULE INTERVENTION CHIRURGICALE

Créer :

Date opératoire

Diagnostic préopératoire

Diagnostic postopératoire

Type d'intervention

Chirurgien

Aide opératoire

Anesthésiste

Type d'anesthésie

Compte rendu opératoire

SUITES POST-OPERATOIRES

Créer un chapitre spécifique :

Evolution post-opératoire

Favorable

Défavorable

Complications

Infection

Hémorragie

Fistule

Récidive

Autres

Observation postopératoire

Texte libre

GESTION DES RENDEZ-VOUS

Créer :

Rendez-vous postopératoire

Rendez-vous de suivi externe

Pour chaque rendez-vous :

Date

Motif

Statut

Prévu

Effectué

Manqué

Afficher l'historique des rendez-vous.

DEVENIR DU PATIENT

Créer un champ obligatoire :

Guéri

Amélioré

Stable

Référé

Transféré

Décédé

Perdu de vue

TABLEAUX DE BORD

Afficher :

Nombre de consultations

Nombre d'hospitalisations

Nombre d'interventions

Nombre de rendez-vous

Nombre de patients suivis

Filtres :

Jour

Semaine

Mois

Année

RAPPORTS STATISTIQUES

Créer automatiquement :

Rapport mensuel

Nombre de consultations

Nombre d'hospitalisations

Nombre d'interventions

Répartition par diagnostic

Répartition par sexe

Répartition par tranche d'âge

Export

Excel

PDF

GESTION DES UTILISATEURS

Profils :

Administrateur

Accès total

Chirurgien

Consultation et intervention

Infirmier

Consultation et suivi

Secrétaire

Enregistrement et rendez-vous

BASE DE DONNÉES SUPABASE

Créer toutes les tables relationnelles nécessaires avec :

RLS activé

Audit des modifications

Historique des actions utilisateur

Prévoir des données de démonstration pour les tests.

L'application doit être responsive, moderne, rapide et adaptée à un environnement hospitalier.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://chirpedia.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/3d41537c-89f7-415c-a686-262d86ced750).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
