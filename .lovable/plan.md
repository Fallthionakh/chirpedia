## Objectif

Étendre chaque barre de recherche pour qu'elle interroge **toutes les colonnes visibles** de la liste correspondante (et pas seulement nom/prénom/n° dossier), en conservant la logique SmartSearch actuelle (tokens AND, identifiants exacts, scoring, surlignage, debounce 300ms).

## Portée par liste

Pour chaque liste, on ajoute au moteur `SmartSearch` les champs manquants. La sélection SQL est élargie quand nécessaire, et le pré-filtre serveur (clause `.or(...ilike...)`) est étendu aux mêmes colonnes.

- **Patients** (`patients/index.tsx`) : + `telephone_parent`, `telephone_urgence`, `adresse`, `sexe` (label), `date_naissance`/tranche d'âge, `structure_reference`, `nom_referent`, `profession_parent`.
- **Consultations** (`consultations/index.tsx`) : indexer toutes les entêtes affichées — patient (nom/prénom/n° dossier), `motif`, `diagnostic_principal`, diagnostics secondaires, `medecin`, `service`, statut, `date_consultation` (format FR).
- **Hospitalisations** (`hospitalisations/index.tsx`) : patient, `numero_dossier_hospi`, `service`, `lit`, `diagnostic_entree`, `medecin`, statut, dates entrée/sortie.
- **Mises en observation** (`observations/index.tsx`) : mêmes champs qu'hospitalisations.
- **VPA** (`vpa/index.tsx`) : patient, `numero_vpa`, `intervention_prevue`, `chirurgien`, `anesthesiste`, statut, décision, motif, date RDV.
- **Rendez-vous** (dashboard + liste RDV) : patient, `motif`, `type`, statut, date/heure.
- **Programme opératoire** (`programme-operatoire/index.tsx`) : patient, `numero_vpa`, `type_intervention`, `chirurgien`, `anesthesiste`, statut, indication, observation, diagnostic.
- **Interventions réalisées** (`interventions/index.tsx`) : patient, `type_intervention`, `chirurgien`, `anesthesiste`, statut, date, indication.
- **Lits** (`lits/index.tsx`) : `numero`, `service`, `chambre`, statut, patient occupant.
- **Corbeille / Suppressions** (`suppressions/index.tsx`) : type entité, patient, motif suppression, auteur, date.
- **Utilisateurs** (`admin/utilisateurs.tsx`) : email, nom, rôle, statut, dernière connexion.
- **Audit** (`admin/audit.tsx`) : utilisateur, action, table, motif, date.

## Implémentation

1. Pour chaque page listée, étendre l'appel à `searchAndScore` en ajoutant les nouveaux `FieldSpec` (mode `text` pour libellés, `identifier` pour n°/téléphones, poids > 1 pour patient et identifiants).
2. Étendre la clause `.or(...ilike...)` du pré-filtre serveur aux mêmes colonnes (ajouter les colonnes manquantes au `select`).
3. Pour les valeurs dérivées (statut affiché, sexe en français, date formatée FR), calculer un champ synthétique côté client passé à `searchAndScore` afin que la saisie « clôturée », « masculin » ou « 12/03/2025 » matche.
4. Mettre à jour les placeholders des `SearchField` pour refléter les nouveaux champs (ex. « Nom, prénom, dossier, tél, diagnostic, service… »).
5. Vérifier que `Highlight` continue de surligner les tokens sur les nouvelles colonnes affichées.

## Hors périmètre

- Aucun changement de schéma SQL, RLS, ou logique métier.
- Pas de modification du composant `SmartSearch`/`SearchField` lui-même (déjà générique).
- Les listes internes de sélection (PatientPicker, BedPicker) ne sont pas touchées — elles ont déjà leur propre logique adaptée.
