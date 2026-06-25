## Reconfiguration complète du module VPA

### Constat préalable
- Le rôle `medecin_anesthesiste` **existe déjà** dans l'application (libellé actuel : « Médecin anesthésiste »). Je le renommerai en « Médecin anesthésiste-réanimateur » et je lui donnerai les droits VPA dédiés — inutile d'en créer un second.
- La VPA actuelle est un simple onglet de `PrescriptionDialog` avec 4 champs (`numero_vpa`, `date_vpa`, `decision_vpa`, `anesthesiste_vpa`) stockés sur `prescriptions`. C'est largement insuffisant pour le workflow demandé. Je vais créer un module VPA dédié, branché à la demande existante.

---

### 1. Base de données (migration unique)

**a. Nouvelle table `vpa_requests`** (1 ligne par demande VPA, liée à la prescription d'origine et au patient)

Champs métier :
- Lien : `prescription_id` (FK, la demande créée par le chirurgien dans « Demande examen »), `patient_id`, `consultation_id`, `intervention_prevue`, `chirurgien_id`, `diagnostic`, `niveau_urgence` (`programmee|urgente|tres_urgente`), `date_intervention_souhaitee`, `observations_chirurgien`, `poids_demande`.
- Rendez-vous : `rdv_date`, `rdv_heure`, `rdv_lieu`, `anesthesiste_id` (FK profiles), `rdv_consignes`, `rdv_statut` (`non_fixe|fixe|venu|absent|reporte`).
- VPA — antécédents : `atcd_medicaux`, `atcd_chirurgicaux`, `atcd_anesthesiques`, `allergies`, `asthme` (bool), `cardiopathie` (bool), `epilepsie` (bool), `drepanocytose` (bool), `diabete` (bool), `traitements_en_cours`, `autres_pathologies`.
- Constantes : `poids`, `taille`, `temperature`, `ta_systolique`, `ta_diastolique`, `frequence_cardiaque`, `frequence_respiratoire`, `spo2`.
- Examen clinique : `etat_general`, `exam_cardio`, `exam_respi`, `exam_neuro`, `observations_cliniques`.
- Voies aériennes : `mallampati` (1-4), `ouverture_buccale`, `mobilite_cervicale`, `dentition`, `intubation_difficile` (bool), `voies_aeriennes_observation`.
- Évaluation : `asa` (I-V), `risque_anesthesique` (`faible|modere|eleve`), `jeune_conforme` (bool), `heure_dernier_solide`, `heure_dernier_liquide`.
- Plan : `type_anesthesie` (text[]), `technique_ventilation`, `monitoring`, `premedication`, `antibioprophylaxie`, `besoin_produits_sanguins` (bool), `besoin_reanimation_postop` (bool), `admission_soins_intensifs` (bool).
- Décision : `decision` (`validee|non_validee|reportee`), `motif` (text), `motif_categorie` (`exams_incomplets|bio_anormale|infection|jeune_non_respecte|etat_instable|risque_eleve|avis_specialise|autre`), `recommandations`, `nouvelle_date_proposee`, `date_realisation_vpa`.
- Statut global : `statut` (`nouvelle|rdv_non_fixe|rdv_fixe|exams_attente|exams_disponibles|vpa_en_cours|validee|non_validee|reportee|annulee`).
- Standards : `created_by`, `created_at`, `updated_at`, `consulte_par_chirurgien_le`.

Contraintes : `decision='non_validee'` ou `'reportee'` ⇒ `motif` NOT NULL (trigger).
Trigger d'auto-statut : à chaque UPDATE, recalcule `statut` en fonction de `rdv_statut`, exams cochés, décision.
Trigger `updated_at`.

**b. Table `vpa_exam_items`** (checklist examens préalables, 1..N par `vpa_request`)
- `vpa_id` (FK cascade), `code` (`nfs|groupe|coag|glycemie|iono|creat|ecg|rx_thorax|echo|scanner|irm|autre`), `libelle`, `demande` (bool), `resultat_disponible` (bool), `date_realisation`, `fichier_url`, `observation`.

**c. Table `vpa_history`** (traçabilité automatique)
- `vpa_id`, `action` (`created|rdv_fixe|rdv_modifie|exams_verifies|vpa_realisee|decision|consultee_chirurgien|modifiee|annulee`), `details` (jsonb), `acteur_id`, `created_at`.
- Trigger AFTER INSERT/UPDATE sur `vpa_requests` qui écrit une ligne par changement de statut/décision.

**d. RLS & GRANT** (sur les 3 tables)
- Chirurgien : SELECT/INSERT/UPDATE sur ses propres demandes (création + lecture de la décision).
- `medecin_anesthesiste` : SELECT toutes les demandes, UPDATE (rdv, vérif exams, réalisation VPA, décision).
- `infirmier`, `technicien_radiologie` : SELECT + UPDATE des champs `vpa_exam_items` (résultats).
- `administrateur` : tout.
- GRANT standards (`authenticated`, `service_role`).

**e. Mise à jour du libellé du rôle**
- Permissions `src/lib/permissions.ts` : renommer label `"Médecin anesthésiste"` → `"Médecin anesthésiste-réanimateur"`, étendre la liste de pages accessibles avec `/vpa`.

---

### 2. Workflow front

**a. Côté chirurgien — onglet VPA de `PrescriptionDialog`**
- Remplacer les 4 champs actuels par un formulaire compact : intervention prévue, diagnostic, niveau d'urgence, date souhaitée, poids, observations. Les infos patient (nom, âge, sexe, n° dossier) sont auto-affichées en lecture seule.
- À l'enregistrement : crée la `prescription` (type=`vpa`, conservée pour la traçabilité existante) **et** une ligne `vpa_requests` (statut `nouvelle` → `rdv_non_fixe`) avec sa checklist `vpa_exam_items` par défaut (12 items, `demande=false`).

**b. Nouvelle page `/vpa` (liste — visible par anesthésiste, chirurgien, admin)**
- Colonnes : N° dossier, patient, âge, intervention, chirurgien, date demande, date RDV, statut (badge couleur), actions.
- Filtres : statut, urgence, anesthésiste affecté, période, recherche patient.
- Actions selon rôle + statut : `Voir`, `Fixer RDV`, `Vérifier examens`, `Effectuer VPA`, `Valider décision`, `Annuler`.

**c. Page détail `/vpa/$id` — 5 sections en onglets**
1. **Demande** (lecture seule, alimentée par la prescription).
2. **Rendez-vous** (édition anesthésiste/admin) : date, heure, lieu, anesthésiste affecté, consignes, statut RDV.
3. **Examens complémentaires** : checklist `vpa_exam_items` éditable (cocher demandé, marquer résultat dispo, upload fichier via bucket `examens` existant, observation).
4. **Réalisation VPA** (anesthésiste) : tous les blocs (antécédents, constantes, examen clinique, voies aériennes, évaluation, plan).
5. **Décision** : radio `validée / non validée / reportée`. Si non validée/reportée → `motif_categorie` (select), `motif` (textarea), `recommandations`, `nouvelle_date_proposee` (si reportée) — **bouton désactivé** tant que ces champs ne sont pas remplis.

**d. Côté chirurgien — bloc « Statut VPA » sur la fiche patient/consultation**
- Affiche : statut, date RDV, date réalisation, décision, ASA, risque, type anesthésie, motif/recommandations.
- Bouton « Programmer intervention » : **désactivé** sauf si `decision='validee'`. Cliquer marque automatiquement `consulte_par_chirurgien_le`.

**e. Historique** : section dépliable en bas du détail VPA, lit `vpa_history` triée chrono décroissante.

---

### 3. Détails techniques

- `medecin_anesthesiste` **n'est pas recréé** ; seul son libellé évolue. Si vous souhaitez malgré tout un second rôle distinct, dites-le-moi.
- Bucket fichiers : `examens` (déjà présent) — clé `vpa/{vpa_id}/{exam_code}/{filename}`.
- Tous les triggers (auto-statut, motif obligatoire, historique) sont en `SECURITY DEFINER` avec `search_path=public`.
- Pas de changement de schéma sur `prescriptions` (rétrocompat), mais on n'enrichit plus ses 4 champs VPA : ils restent pour les anciens enregistrements.

### Hors-scope
- Notifications push/email à l'anesthésiste ou au chirurgien (peut être ajouté plus tard).
- PDF récap VPA (à demander dans une 2e itération).

Confirmez et je passe en build.
