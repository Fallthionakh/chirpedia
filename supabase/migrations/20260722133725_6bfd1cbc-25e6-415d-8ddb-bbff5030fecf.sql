
CREATE OR REPLACE FUNCTION public.merge_patient_duplicates()
RETURNS TABLE(groupe int, survivant uuid, fusionnes int) AS $$
DECLARE
  grp RECORD;
  survivor uuid;
  loser uuid;
  losers uuid[];
  filled_cols text[];
  merged_count int := 0;
  grp_index int := 0;
BEGIN
  FOR grp IN
    WITH n AS (
      SELECT id,
             lower(trim(coalesce(nom,'')))     AS nn,
             lower(trim(coalesce(prenom,'')))  AS pp,
             right(regexp_replace(coalesce(telephone_parent,''),  '\D', '', 'g'), 8) AS tp,
             right(regexp_replace(coalesce(telephone_urgence,''), '\D', '', 'g'), 8) AS tu,
             date_enregistrement, created_at
      FROM public.patients WHERE deleted_at IS NULL
    ),
    keyed AS (
      SELECT id, nn, pp, tp AS phone, date_enregistrement, created_at FROM n WHERE nn<>'' AND pp<>'' AND tp<>''
      UNION ALL
      SELECT id, nn, pp, tu AS phone, date_enregistrement, created_at FROM n WHERE nn<>'' AND pp<>'' AND tu<>'' AND tu <> tp
    ),
    grouped AS (
      SELECT nn, pp, phone,
             array_agg(id ORDER BY date_enregistrement DESC NULLS LAST, created_at DESC NULLS LAST) AS ids
      FROM keyed GROUP BY nn, pp, phone
    )
    SELECT nn, pp, phone, ids FROM grouped WHERE array_length(ids,1) > 1
  LOOP
    survivor := grp.ids[1];
    losers   := grp.ids[2:array_length(grp.ids,1)];

    -- Dédupliquer si un patient apparaît dans plusieurs groupes
    IF EXISTS (SELECT 1 FROM public.patients WHERE id = survivor AND deleted_at IS NOT NULL) THEN
      CONTINUE;
    END IF;

    filled_cols := ARRAY[]::text[];

    FOREACH loser IN ARRAY losers LOOP
      -- Ignorer un doublon déjà fusionné dans un groupe précédent
      IF EXISTS (SELECT 1 FROM public.patients WHERE id = loser AND deleted_at IS NOT NULL) THEN
        CONTINUE;
      END IF;

      -- 1) Compléter les champs vides du survivant avec ceux du perdant
      UPDATE public.patients s SET
        ancien_numero_dossier = COALESCE(NULLIF(s.ancien_numero_dossier,''), l.ancien_numero_dossier),
        sexe                  = COALESCE(s.sexe, l.sexe),
        date_naissance        = COALESCE(s.date_naissance, l.date_naissance),
        tranche_age           = COALESCE(NULLIF(s.tranche_age,''), l.tranche_age),
        adresse               = COALESCE(NULLIF(s.adresse,''), l.adresse),
        telephone_parent      = COALESCE(NULLIF(s.telephone_parent,''), l.telephone_parent),
        personne_a_contacter  = COALESCE(NULLIF(s.personne_a_contacter,''), l.personne_a_contacter),
        telephone_urgence     = COALESCE(NULLIF(s.telephone_urgence,''), l.telephone_urgence),
        couverture_medicale   = COALESCE(NULLIF(s.couverture_medicale,''), l.couverture_medicale),
        structure_reference   = COALESCE(s.structure_reference, l.structure_reference),
        structure_nom         = COALESCE(NULLIF(s.structure_nom,''), l.structure_nom),
        structure_adresse     = COALESCE(NULLIF(s.structure_adresse,''), l.structure_adresse),
        structure_telephone   = COALESCE(NULLIF(s.structure_telephone,''), l.structure_telephone),
        atcd_medicaux         = COALESCE(NULLIF(s.atcd_medicaux,''), l.atcd_medicaux),
        atcd_chirurgicaux     = COALESCE(NULLIF(s.atcd_chirurgicaux,''), l.atcd_chirurgicaux),
        atcd_allergiques      = COALESCE(NULLIF(s.atcd_allergiques,''), l.atcd_allergiques),
        atcd_medicamenteux    = COALESCE(NULLIF(s.atcd_medicamenteux,''), l.atcd_medicamenteux),
        atcd_familiaux_malformations = COALESCE(NULLIF(s.atcd_familiaux_malformations,''), l.atcd_familiaux_malformations),
        atcd_familiaux_hereditaires  = COALESCE(NULLIF(s.atcd_familiaux_hereditaires,''),  l.atcd_familiaux_hereditaires),
        atcd_familiaux_autres        = COALESCE(NULLIF(s.atcd_familiaux_autres,''),        l.atcd_familiaux_autres),
        devenir               = COALESCE(s.devenir, l.devenir),
        devenir_date          = COALESCE(s.devenir_date, l.devenir_date),
        devenir_commentaire   = COALESCE(NULLIF(s.devenir_commentaire,''), l.devenir_commentaire),
        updated_at            = now()
      FROM public.patients l
      WHERE s.id = survivor AND l.id = loser;

      -- 2) Résoudre les conflits d'unicité sur dossiers actifs côté perdant
      -- Hospitalisations : clôturer les actives du perdant si le survivant en a déjà une
      IF EXISTS (
        SELECT 1 FROM public.hospitalisations
        WHERE patient_id = survivor AND deleted_at IS NULL
          AND date_sortie IS NULL AND hospitalization_status <> 'cloturee' AND pending_admission = false
      ) THEN
        UPDATE public.hospitalisations
        SET hospitalization_status = 'cloturee', date_sortie = COALESCE(date_sortie, CURRENT_DATE), updated_at = now()
        WHERE patient_id = loser AND deleted_at IS NULL
          AND date_sortie IS NULL AND hospitalization_status <> 'cloturee' AND pending_admission = false;
      END IF;

      -- Consultations : clôturer les 'en_cours' du perdant si le survivant en a déjà une
      IF EXISTS (SELECT 1 FROM public.consultations WHERE patient_id = survivor AND deleted_at IS NULL AND statut = 'en_cours') THEN
        UPDATE public.consultations SET statut = 'cloturee', updated_at = now()
        WHERE patient_id = loser AND deleted_at IS NULL AND statut = 'en_cours';
      END IF;

      -- VPA actives : annuler les VPA actives du perdant si le survivant en a déjà une
      IF EXISTS (
        SELECT 1 FROM public.vpa_requests
        WHERE patient_id = survivor AND deleted_at IS NULL
          AND statut NOT IN ('validee','non_validee','annulee','reportee')
      ) THEN
        UPDATE public.vpa_requests SET statut = 'annulee', updated_at = now()
        WHERE patient_id = loser AND deleted_at IS NULL
          AND statut NOT IN ('validee','non_validee','annulee','reportee');
      END IF;

      -- Interventions même date : décaler d'une seconde côté perdant en cas de collision (unique sur patient_id+date_operatoire)
      UPDATE public.interventions li
      SET date_operatoire = li.date_operatoire + interval '1 second', updated_at = now()
      WHERE li.patient_id = loser AND li.deleted_at IS NULL AND li.date_operatoire IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM public.interventions si
          WHERE si.patient_id = survivor AND si.deleted_at IS NULL
            AND si.date_operatoire = li.date_operatoire
        );

      -- 3) Réattacher tout le parcours au survivant
      UPDATE public.consultations              SET patient_id = survivor WHERE patient_id = loser;
      UPDATE public.hospitalisations           SET patient_id = survivor WHERE patient_id = loser;
      UPDATE public.interventions              SET patient_id = survivor WHERE patient_id = loser;
      UPDATE public.vpa_requests               SET patient_id = survivor WHERE patient_id = loser;
      UPDATE public.programmation_interventions SET patient_id = survivor WHERE patient_id = loser;
      UPDATE public.rendez_vous                SET patient_id = survivor WHERE patient_id = loser;
      UPDATE public.prescriptions              SET patient_id = survivor WHERE patient_id = loser;
      UPDATE public.specialty_prescriptions    SET patient_id = survivor WHERE patient_id = loser;
      UPDATE public.traitements                SET patient_id = survivor WHERE patient_id = loser;
      UPDATE public.examens                    SET patient_id = survivor WHERE patient_id = loser;
      UPDATE public.exam_files                 SET patient_id = survivor WHERE patient_id = loser;
      UPDATE public.intervention_files         SET patient_id = survivor WHERE patient_id = loser;
      UPDATE public.patient_documents          SET patient_id = survivor WHERE patient_id = loser;
      UPDATE public.operative_reports          SET patient_id = survivor WHERE patient_id = loser;

      -- 4) Soft-delete du doublon (bypass du trigger cascade pour ne pas supprimer le parcours ré-attribué : déjà transféré)
      UPDATE public.patients SET
        deleted_at = now(),
        deletion_reason = 'Fusion doublon → ' || survivor::text,
        updated_at = now()
      WHERE id = loser AND deleted_at IS NULL;

      -- 5) Journal
      INSERT INTO public.audit_log(user_id, action, table_name, row_id, details)
      VALUES (NULL, 'merge_duplicate', 'patients', survivor,
              jsonb_build_object('loser', loser, 'nom', grp.nn, 'prenom', grp.pp, 'phone_key', grp.phone));

      merged_count := merged_count + 1;
    END LOOP;

    grp_index := grp_index + 1;
    groupe := grp_index;
    survivant := survivor;
    fusionnes := array_length(losers,1);
    RETURN NEXT;
  END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.merge_patient_duplicates() FROM PUBLIC, anon, authenticated;

-- Exécution immédiate
SELECT * FROM public.merge_patient_duplicates();
