
DO $$
DECLARE
  grp RECORD;
  master_id uuid;
  dup_ids uuid[];
  master_num text;
  details jsonb;
BEGIN
  FOR grp IN
    SELECT ancien_numero_dossier, array_agg(id ORDER BY created_at DESC) AS ids
    FROM public.patients
    WHERE ancien_numero_dossier IS NOT NULL
      AND trim(ancien_numero_dossier) <> ''
      AND deleted_at IS NULL
    GROUP BY ancien_numero_dossier
    HAVING COUNT(*) > 1
  LOOP
    master_id := grp.ids[1];
    dup_ids := grp.ids[2:array_length(grp.ids,1)];

    SELECT numero_dossier INTO master_num FROM public.patients WHERE id = master_id;

    -- Compléter colonnes texte vides
    UPDATE public.patients m SET
      prenom = COALESCE(NULLIF(m.prenom,''), (SELECT prenom FROM public.patients WHERE id = ANY(dup_ids) AND COALESCE(prenom,'')<>'' ORDER BY created_at DESC LIMIT 1)),
      nom = COALESCE(NULLIF(m.nom,''), (SELECT nom FROM public.patients WHERE id = ANY(dup_ids) AND COALESCE(nom,'')<>'' ORDER BY created_at DESC LIMIT 1)),
      adresse = COALESCE(NULLIF(m.adresse,''), (SELECT adresse FROM public.patients WHERE id = ANY(dup_ids) AND COALESCE(adresse,'')<>'' ORDER BY created_at DESC LIMIT 1)),
      telephone_parent = COALESCE(NULLIF(m.telephone_parent,''), (SELECT telephone_parent FROM public.patients WHERE id = ANY(dup_ids) AND COALESCE(telephone_parent,'')<>'' ORDER BY created_at DESC LIMIT 1)),
      personne_a_contacter = COALESCE(NULLIF(m.personne_a_contacter,''), (SELECT personne_a_contacter FROM public.patients WHERE id = ANY(dup_ids) AND COALESCE(personne_a_contacter,'')<>'' ORDER BY created_at DESC LIMIT 1)),
      telephone_urgence = COALESCE(NULLIF(m.telephone_urgence,''), (SELECT telephone_urgence FROM public.patients WHERE id = ANY(dup_ids) AND COALESCE(telephone_urgence,'')<>'' ORDER BY created_at DESC LIMIT 1)),
      couverture_medicale = COALESCE(NULLIF(m.couverture_medicale,''), (SELECT couverture_medicale FROM public.patients WHERE id = ANY(dup_ids) AND COALESCE(couverture_medicale,'')<>'' ORDER BY created_at DESC LIMIT 1)),
      atcd_medicaux = COALESCE(NULLIF(m.atcd_medicaux,''), (SELECT atcd_medicaux FROM public.patients WHERE id = ANY(dup_ids) AND COALESCE(atcd_medicaux,'')<>'' ORDER BY created_at DESC LIMIT 1)),
      atcd_chirurgicaux = COALESCE(NULLIF(m.atcd_chirurgicaux,''), (SELECT atcd_chirurgicaux FROM public.patients WHERE id = ANY(dup_ids) AND COALESCE(atcd_chirurgicaux,'')<>'' ORDER BY created_at DESC LIMIT 1)),
      atcd_allergiques = COALESCE(NULLIF(m.atcd_allergiques,''), (SELECT atcd_allergiques FROM public.patients WHERE id = ANY(dup_ids) AND COALESCE(atcd_allergiques,'')<>'' ORDER BY created_at DESC LIMIT 1)),
      atcd_medicamenteux = COALESCE(NULLIF(m.atcd_medicamenteux,''), (SELECT atcd_medicamenteux FROM public.patients WHERE id = ANY(dup_ids) AND COALESCE(atcd_medicamenteux,'')<>'' ORDER BY created_at DESC LIMIT 1)),
      atcd_familiaux_malformations = COALESCE(NULLIF(m.atcd_familiaux_malformations,''), (SELECT atcd_familiaux_malformations FROM public.patients WHERE id = ANY(dup_ids) AND COALESCE(atcd_familiaux_malformations,'')<>'' ORDER BY created_at DESC LIMIT 1)),
      atcd_familiaux_hereditaires = COALESCE(NULLIF(m.atcd_familiaux_hereditaires,''), (SELECT atcd_familiaux_hereditaires FROM public.patients WHERE id = ANY(dup_ids) AND COALESCE(atcd_familiaux_hereditaires,'')<>'' ORDER BY created_at DESC LIMIT 1)),
      atcd_familiaux_autres = COALESCE(NULLIF(m.atcd_familiaux_autres,''), (SELECT atcd_familiaux_autres FROM public.patients WHERE id = ANY(dup_ids) AND COALESCE(atcd_familiaux_autres,'')<>'' ORDER BY created_at DESC LIMIT 1)),
      devenir_commentaire = COALESCE(NULLIF(m.devenir_commentaire,''), (SELECT devenir_commentaire FROM public.patients WHERE id = ANY(dup_ids) AND COALESCE(devenir_commentaire,'')<>'' ORDER BY created_at DESC LIMIT 1)),
      tranche_age = COALESCE(NULLIF(m.tranche_age,''), (SELECT tranche_age FROM public.patients WHERE id = ANY(dup_ids) AND COALESCE(tranche_age,'')<>'' ORDER BY created_at DESC LIMIT 1)),
      sexe = COALESCE(m.sexe, (SELECT sexe FROM public.patients WHERE id = ANY(dup_ids) AND sexe IS NOT NULL ORDER BY created_at DESC LIMIT 1)),
      date_naissance = COALESCE(m.date_naissance, (SELECT date_naissance FROM public.patients WHERE id = ANY(dup_ids) AND date_naissance IS NOT NULL ORDER BY created_at DESC LIMIT 1)),
      structure_reference = COALESCE(m.structure_reference, (SELECT structure_reference FROM public.patients WHERE id = ANY(dup_ids) AND structure_reference IS NOT NULL ORDER BY created_at DESC LIMIT 1)),
      devenir = COALESCE(m.devenir, (SELECT devenir FROM public.patients WHERE id = ANY(dup_ids) AND devenir IS NOT NULL ORDER BY created_at DESC LIMIT 1)),
      devenir_date = COALESCE(m.devenir_date, (SELECT devenir_date FROM public.patients WHERE id = ANY(dup_ids) AND devenir_date IS NOT NULL ORDER BY created_at DESC LIMIT 1)),
      updated_at = now()
    WHERE m.id = master_id;

    -- Réaffectation des références
    UPDATE public.consultations SET patient_id = master_id WHERE patient_id = ANY(dup_ids);
    UPDATE public.hospitalisations SET patient_id = master_id WHERE patient_id = ANY(dup_ids);
    UPDATE public.interventions SET patient_id = master_id WHERE patient_id = ANY(dup_ids);
    UPDATE public.programmation_interventions SET patient_id = master_id WHERE patient_id = ANY(dup_ids);
    UPDATE public.operative_reports SET patient_id = master_id WHERE patient_id = ANY(dup_ids);
    UPDATE public.vpa_requests SET patient_id = master_id WHERE patient_id = ANY(dup_ids);
    UPDATE public.rendez_vous SET patient_id = master_id WHERE patient_id = ANY(dup_ids);
    UPDATE public.prescriptions SET patient_id = master_id WHERE patient_id = ANY(dup_ids);
    UPDATE public.specialty_prescriptions SET patient_id = master_id WHERE patient_id = ANY(dup_ids);
    UPDATE public.traitements SET patient_id = master_id WHERE patient_id = ANY(dup_ids);
    UPDATE public.examens SET patient_id = master_id WHERE patient_id = ANY(dup_ids);
    UPDATE public.exam_files SET patient_id = master_id WHERE patient_id = ANY(dup_ids);
    UPDATE public.intervention_files SET patient_id = master_id WHERE patient_id = ANY(dup_ids);

    -- Archivage des doublons
    UPDATE public.patients SET
      deleted_at = now(),
      deletion_reason = 'Fusionné dans ' || COALESCE(master_num,'') || ' (ancien ' || grp.ancien_numero_dossier || ')',
      updated_at = now()
    WHERE id = ANY(dup_ids);

    details := jsonb_build_object(
      'master_id', master_id,
      'master_numero', master_num,
      'ancien_numero', grp.ancien_numero_dossier,
      'merged_ids', to_jsonb(dup_ids),
      'merged_count', array_length(dup_ids,1)
    );

    INSERT INTO public.audit_log(user_id, action, table_name, row_id, details)
    VALUES (NULL, 'merge_patient', 'patients', master_id, details);
  END LOOP;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS patients_ancien_numero_unique_active
  ON public.patients (ancien_numero_dossier)
  WHERE ancien_numero_dossier IS NOT NULL
    AND deleted_at IS NULL
    AND trim(ancien_numero_dossier) <> '';
