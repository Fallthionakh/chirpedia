CREATE TABLE public.anesthetic_monitoring (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 patient_id uuid NOT NULL REFERENCES public.patients(id),
 programmation_id uuid UNIQUE REFERENCES public.programmation_interventions(id),
 intervention_id uuid UNIQUE REFERENCES public.interventions(id),
 status text NOT NULL DEFAULT 'en_cours' CHECK (status IN ('en_cours','terminee')),
 data jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(data) = 'object'),
 created_by uuid NOT NULL DEFAULT auth.uid(),
 updated_by uuid NOT NULL DEFAULT auth.uid(),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT monitoring_one_source CHECK (num_nonnulls(programmation_id, intervention_id) = 1)
);
GRANT SELECT, INSERT, UPDATE ON public.anesthetic_monitoring TO authenticated;
GRANT ALL ON public.anesthetic_monitoring TO service_role;
ALTER TABLE public.anesthetic_monitoring ENABLE ROW LEVEL SECURITY;
CREATE POLICY monitoring_select ON public.anesthetic_monitoring FOR SELECT TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier','archiviste']::public.app_role[]));
CREATE POLICY monitoring_insert ON public.anesthetic_monitoring FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid() AND updated_by = auth.uid() AND public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier']::public.app_role[]));
CREATE POLICY monitoring_update ON public.anesthetic_monitoring FOR UPDATE TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier']::public.app_role[])) WITH CHECK (updated_by = auth.uid() AND public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier']::public.app_role[]));
CREATE INDEX anesthetic_monitoring_patient_idx ON public.anesthetic_monitoring(patient_id);
CREATE FUNCTION public.validate_anesthetic_monitoring() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE source_patient uuid;
BEGIN
 IF TG_OP = 'UPDATE' THEN
  IF NEW.patient_id IS DISTINCT FROM OLD.patient_id OR NEW.programmation_id IS DISTINCT FROM OLD.programmation_id OR NEW.intervention_id IS DISTINCT FROM OLD.intervention_id THEN
   RAISE EXCEPTION 'Le patient et l intervention de la fiche ne peuvent pas être changés';
  END IF;
  NEW.created_by := OLD.created_by;
  NEW.created_at := OLD.created_at;
 END IF;
 IF NEW.programmation_id IS NOT NULL THEN
  SELECT patient_id INTO source_patient FROM public.programmation_interventions WHERE id = NEW.programmation_id AND deleted_at IS NULL;
 ELSE
  SELECT patient_id INTO source_patient FROM public.interventions WHERE id = NEW.intervention_id AND deleted_at IS NULL;
 END IF;
 IF source_patient IS NULL OR source_patient IS DISTINCT FROM NEW.patient_id THEN
  RAISE EXCEPTION 'Le patient ne correspond pas à l intervention active';
 END IF;
 NEW.updated_at := clock_timestamp();
 RETURN NEW;
END $$;
CREATE TRIGGER validate_anesthetic_monitoring BEFORE INSERT OR UPDATE ON public.anesthetic_monitoring FOR EACH ROW EXECUTE FUNCTION public.validate_anesthetic_monitoring();