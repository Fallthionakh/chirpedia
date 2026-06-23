# Plan : Actions post-consultation + module Traitement

## 1. Boutons d'action en fin de consultation
Dans `src/routes/_authenticated/consultations/$id.tsx`, après l'enregistrement, afficher trois boutons :

- **Rendez-vous** → ouvre un dialog (nouveau composant `RendezVousDialog`) avec date, heure, motif, type, commentaire. Insert dans `rendez_vous` (patient_id pré-rempli, type=`consultation` par défaut). Apparaît automatiquement dans l'agenda existant via la table partagée.
- **Hospitaliser** → redirige vers `/hospitalisations/nouveau?patient_id=<id>` (pré-sélection du patient via `PatientPicker`). Le patient figure ensuite dans la liste des hospitalisations.
- **Traitement** → ouvre la page Traitement (point 2).

## 2. Page / Dialog Traitement (prescription infirmière)

Nouveau composant `TraitementDialog` accessible depuis la consultation **et** la fiche d'hospitalisation. Deux onglets :

### Onglet Médicament
- Médicament (texte libre + autocomplétion future)
- **Forme pharmaceutique** : combobox alimenté par une table `formes_pharmaceutiques` (flacon, bouteille, gélule, comprimé, suppositoire, sérum salé, sérum glucosé…). Bouton « + Ajouter » si absent.
- **Voie d'administration** : combobox table `voies_administration` (orale, IV, IM, SC, rectale, cutanée…). Ajout possible.
- Posologie (texte)
- Date/heure de début, fréquence (toutes les X heures), durée
- **Délai de retard** : nombre + unité (min/heure/jour) — au-delà, le statut bascule en « en retard ».

### Onglet Acte
- Acte : combobox table `actes_infirmiers` (pose voie veineuse, prélèvement, contrôle signes vitaux…). Ajout possible.
- Date/heure planifiée, fréquence, délai de retard, instructions.

Chaque ligne enregistrée dans une nouvelle table `traitements` avec ses occurrences planifiées dans `traitement_executions` (status : `a_faire` / `fait` / `en_retard` — `en_retard` calculé dynamiquement).

## 3. Intégration dans Surveillance hospitalière

Dans `hospitalisations/$id.tsx`, le dialog « Nouvelle surveillance » reçoit une nouvelle section **Traitements à exécuter** :
- Liste les `traitement_executions` du patient dont `scheduled_at` est ≤ maintenant + fenêtre, triées par heure.
- Une ligne par exécution avec : libellé (médicament/acte + posologie/voie), heure prévue, **badge statut** :
  - vert « Fait »
  - bleu « À faire »
  - rouge « En retard » (si `now > scheduled_at + delai_retard` et non fait)
- Clic sur la ligne → popup : checkbox « Effectué », date, heure (pré-remplies à maintenant), observation. Enregistre dans `traitement_executions` (`done_at`, `done_by`, `observation`).

La section Traitement de la surveillance existante (constantes vitales) reste inchangée ; on ajoute juste ce panneau au-dessus du formulaire des constantes.

## 4. Base de données (migration)

Tables ajoutées (toutes avec GRANT + RLS basée sur `has_any_role`) :

```text
formes_pharmaceutiques(id, libelle UNIQUE)
voies_administration(id, libelle UNIQUE)
actes_infirmiers(id, libelle UNIQUE)

traitements(
  id, patient_id, consultation_id NULL, hospitalisation_id NULL,
  type ('medicament'|'acte'),
  medicament TEXT, forme_id, voie_id, posologie TEXT,
  acte_id, instructions TEXT,
  debut_at TIMESTAMPTZ, frequence_heures INT, duree_jours INT,
  retard_valeur INT, retard_unite ('minute'|'heure'|'jour'),
  cree_par, created_at, updated_at, deleted_at
)

traitement_executions(
  id, traitement_id, scheduled_at TIMESTAMPTZ,
  done_at TIMESTAMPTZ NULL, done_by UUID NULL, observation TEXT
)
```

Seed initial des listes (formes, voies, actes courants).

RLS : `infirmier`, `chirurgien`, `medecin_anesthesiste`, `administrateur` peuvent lire/écrire ; les médecins créent les `traitements`, l'infirmier marque les exécutions.

## 5. Fichiers touchés
- `supabase/migrations/<new>.sql` (tables + seed + policies + GRANT)
- `src/components/RendezVousDialog.tsx` (nouveau)
- `src/components/TraitementDialog.tsx` (nouveau)
- `src/components/SurveillanceTraitements.tsx` (nouveau — panneau dans surveillance)
- `src/routes/_authenticated/consultations/$id.tsx` (3 boutons d'action)
- `src/routes/_authenticated/hospitalisations/$id.tsx` (intégration surveillance + bouton Traitement)
- `src/routes/_authenticated/hospitalisations/nouveau.tsx` (pré-remplissage `patient_id` via querystring)

## Hors périmètre
- Notifications push / rappels automatiques
- Génération automatique d'ordonnance PDF pour ces traitements (peut être ajouté ensuite)
