
-- ==========================================
-- Table principale : vpa_requests
-- ==========================================
CREATE TABLE public.vpa_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prescription_id uuid REFERENCES public.prescriptions(id) ON DELETE SET NULL,
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  consultation_id uuid REFERENCES public.consultations(id) ON DELETE SET NULL,
  -- Bloc demande
  intervention_prevue text,
  chirurgien_id uuid REFERENCES auth.users(id),
  diagnostic text,
  niveau_urgence text CHECK (niveau_urgence IN ('programmee','urgente','tres_urgente')),
  date_intervention_souhaitee date,
  observations_chirurgien text,
  poids_demande numeric,
  -- Bloc rendez-vous
  rdv_date date,
  rdv_heure time,
  rdv_lieu text,
  anesthesiste_id uuid REFERENCES auth.users(id),
  rdv_consignes text,
  rdv_statut text NOT NULL DEFAULT 'non_fixe' CHECK (rdv_statut IN ('non_fixe','fixe','venu','absent','reporte')),
  -- Antécédents
  atcd_medicaux text,
  atcd_chirurgicaux text,
  atcd_anesthesiques text,
  allergies text,
  asthme boolean DEFAULT false,
  cardiopathie boolean DEFAULT false,
  epilepsie boolean DEFAULT false,
  drepanocytose boolean DEFAULT false,
  diabete boolean DEFAULT false,
  traitements_en_cours text,
  autres_pathologies text,
  -- Constantes
  poids numeric,
  taille numeric,
  temperature numeric,
  ta_systolique integer,
  ta_diastolique integer,
  frequence_cardiaque integer,
  frequence_respiratoire integer,
  spo2 integer,
  -- Examen clinique
  etat_general text,
  exam_cardio text,
  exam_respi text,
  exam_neuro text,
  observations_cliniques text,
  -- Voies aériennes
  mallampati integer CHECK (mallampati IS NULL OR mallampati BETWEEN 1 AND 4),
  ouverture_buccale text,
  mobilite_cervicale text,
  dentition text,
  intubation_difficile boolean,
  voies_aeriennes_observation text,
  -- Évaluation
  asa text CHECK (asa IS NULL OR asa IN ('I','II','III','IV','V')),
  risque_anesthesique text CHECK (risque_anesthesique IS NULL OR risque_anesthesique IN ('faible','modere','eleve')),
  jeune_conforme boolean,
  heure_dernier_solide time,
  heure_dernier_liquide time,
  -- Plan
  type_anesthesie text[],
  technique_ventilation text,
  monitoring text,
  premedication text,
  antibioprophylaxie text,
  besoin_produits_sanguins boolean,
  besoin_reanimation_postop boolean,
  admission_soins_intensifs boolean,
  -- Décision
  decision text CHECK (decision IS NULL OR decision IN ('validee','non_validee','reportee')),
  motif_categorie text CHECK (motif_categorie IS NULL OR motif_categorie IN ('exams_incomplets','bio_anormale','infection','jeune_non_respecte','etat_instable','risque_eleve','avis_specialise','autre')),
  motif text,
  recommandations text,
  nouvelle_date_proposee date,
  date_realisation_vpa date,
  -- Statut & traçabilité
  statut text NOT NULL DEFAULT 'nouvelle' CHECK (statut IN ('nouvelle','rdv_non_fixe','rdv_fixe','exams_attente','exams_disponibles','vpa_en_cours','validee','non_validee','reportee','annulee')),
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  consulte_par_chirurgien_le timestamptz
);

CREATE INDEX idx_vpa_requests_patient ON public.vpa_requests(patient_id);
CREATE INDEX idx_vpa_requests_anesthesiste ON public.vpa_requests(anesthesiste_id);
CREATE INDEX idx_vpa_requests_statut ON public.vpa_requests(statut);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.vpa_requests TO authenticated;
GRANT ALL ON public.vpa_requests TO service_role;
ALTER TABLE public.vpa_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "vpa_select" ON public.vpa_requests FOR SELECT TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier','technicien_radiologie','archiviste']::app_role[]));

CREATE POLICY "vpa_insert" ON public.vpa_requests FOR INSERT TO authenticated
WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste']::app_role[]));

CREATE POLICY "vpa_update" ON public.vpa_requests FOR UPDATE TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste']::app_role[]))
WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste']::app_role[]));

CREATE POLICY "vpa_delete" ON public.vpa_requests FOR DELETE TO authenticated
USING (public.is_admin(auth.uid()));

-- ==========================================
-- Checklist examens : vpa_exam_items
-- ==========================================
CREATE TABLE public.vpa_exam_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vpa_id uuid NOT NULL REFERENCES public.vpa_requests(id) ON DELETE CASCADE,
  code text NOT NULL,
  libelle text NOT NULL,
  demande boolean NOT NULL DEFAULT false,
  resultat_disponible boolean NOT NULL DEFAULT false,
  date_realisation date,
  fichier_url text,
  observation text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_vpa_exam_items_vpa ON public.vpa_exam_items(vpa_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.vpa_exam_items TO authenticated;
GRANT ALL ON public.vpa_exam_items TO service_role;
ALTER TABLE public.vpa_exam_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "vei_select" ON public.vpa_exam_items FOR SELECT TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier','technicien_radiologie','archiviste']::app_role[]));

CREATE POLICY "vei_write" ON public.vpa_exam_items FOR ALL TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier','technicien_radiologie']::app_role[]))
WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier','technicien_radiologie']::app_role[]));

-- ==========================================
-- Historique : vpa_history
-- ==========================================
CREATE TABLE public.vpa_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vpa_id uuid NOT NULL REFERENCES public.vpa_requests(id) ON DELETE CASCADE,
  action text NOT NULL,
  details jsonb,
  acteur_id uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_vpa_history_vpa ON public.vpa_history(vpa_id);

GRANT SELECT, INSERT ON public.vpa_history TO authenticated;
GRANT ALL ON public.vpa_history TO service_role;
ALTER TABLE public.vpa_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "vh_select" ON public.vpa_history FOR SELECT TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier','technicien_radiologie','archiviste']::app_role[]));

CREATE POLICY "vh_insert" ON public.vpa_history FOR INSERT TO authenticated
WITH CHECK (true);

-- ==========================================
-- Triggers
-- ==========================================

-- updated_at
CREATE TRIGGER trg_vpa_requests_updated BEFORE UPDATE ON public.vpa_requests
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER trg_vpa_exam_items_updated BEFORE UPDATE ON public.vpa_exam_items
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Motif obligatoire si décision non validée/reportée
CREATE OR REPLACE FUNCTION public.vpa_validate_decision()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.decision IN ('non_validee','reportee') THEN
    IF NEW.motif IS NULL OR length(trim(NEW.motif)) = 0 THEN
      RAISE EXCEPTION 'Un motif est obligatoire lorsque la décision est non validée ou reportée';
    END IF;
    IF NEW.motif_categorie IS NULL THEN
      RAISE EXCEPTION 'La catégorie du motif est obligatoire lorsque la décision est non validée ou reportée';
    END IF;
    IF NEW.decision = 'reportee' AND NEW.nouvelle_date_proposee IS NULL THEN
      RAISE EXCEPTION 'Une nouvelle date est obligatoire lorsque la VPA est reportée';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_vpa_validate_decision BEFORE INSERT OR UPDATE ON public.vpa_requests
FOR EACH ROW EXECUTE FUNCTION public.vpa_validate_decision();

-- Calcul automatique du statut global
CREATE OR REPLACE FUNCTION public.vpa_compute_statut()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.statut = 'annulee' THEN
    RETURN NEW;
  END IF;
  IF NEW.decision = 'validee' THEN
    NEW.statut := 'validee';
  ELSIF NEW.decision = 'non_validee' THEN
    NEW.statut := 'non_validee';
  ELSIF NEW.decision = 'reportee' THEN
    NEW.statut := 'reportee';
  ELSIF NEW.date_realisation_vpa IS NOT NULL THEN
    NEW.statut := 'vpa_en_cours';
  ELSIF NEW.rdv_statut = 'venu' THEN
    NEW.statut := 'vpa_en_cours';
  ELSIF NEW.rdv_statut IN ('fixe','absent','reporte') THEN
    NEW.statut := 'rdv_fixe';
  ELSE
    NEW.statut := 'rdv_non_fixe';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_vpa_compute_statut BEFORE INSERT OR UPDATE ON public.vpa_requests
FOR EACH ROW EXECUTE FUNCTION public.vpa_compute_statut();

-- Historique automatique
CREATE OR REPLACE FUNCTION public.vpa_log_history()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.vpa_history(vpa_id, action, acteur_id, details)
    VALUES (NEW.id, 'created', auth.uid(), jsonb_build_object('statut', NEW.statut));
    RETURN NEW;
  END IF;
  -- UPDATE
  IF NEW.rdv_statut IS DISTINCT FROM OLD.rdv_statut OR NEW.rdv_date IS DISTINCT FROM OLD.rdv_date OR NEW.rdv_heure IS DISTINCT FROM OLD.rdv_heure THEN
    INSERT INTO public.vpa_history(vpa_id, action, acteur_id, details)
    VALUES (NEW.id, CASE WHEN OLD.rdv_date IS NULL THEN 'rdv_fixe' ELSE 'rdv_modifie' END, auth.uid(),
            jsonb_build_object('rdv_date', NEW.rdv_date, 'rdv_heure', NEW.rdv_heure, 'rdv_statut', NEW.rdv_statut));
  END IF;
  IF NEW.date_realisation_vpa IS DISTINCT FROM OLD.date_realisation_vpa AND NEW.date_realisation_vpa IS NOT NULL THEN
    INSERT INTO public.vpa_history(vpa_id, action, acteur_id, details)
    VALUES (NEW.id, 'vpa_realisee', auth.uid(), jsonb_build_object('date', NEW.date_realisation_vpa));
  END IF;
  IF NEW.decision IS DISTINCT FROM OLD.decision AND NEW.decision IS NOT NULL THEN
    INSERT INTO public.vpa_history(vpa_id, action, acteur_id, details)
    VALUES (NEW.id, 'decision', auth.uid(),
            jsonb_build_object('decision', NEW.decision, 'motif', NEW.motif, 'motif_categorie', NEW.motif_categorie));
  END IF;
  IF NEW.consulte_par_chirurgien_le IS DISTINCT FROM OLD.consulte_par_chirurgien_le AND NEW.consulte_par_chirurgien_le IS NOT NULL THEN
    INSERT INTO public.vpa_history(vpa_id, action, acteur_id, details)
    VALUES (NEW.id, 'consultee_chirurgien', auth.uid(), jsonb_build_object('le', NEW.consulte_par_chirurgien_le));
  END IF;
  IF NEW.statut = 'annulee' AND OLD.statut <> 'annulee' THEN
    INSERT INTO public.vpa_history(vpa_id, action, acteur_id, details)
    VALUES (NEW.id, 'annulee', auth.uid(), NULL);
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_vpa_log_history AFTER INSERT OR UPDATE ON public.vpa_requests
FOR EACH ROW EXECUTE FUNCTION public.vpa_log_history();
