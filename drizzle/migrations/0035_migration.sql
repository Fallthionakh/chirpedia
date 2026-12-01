CREATE TABLE public.attente_programmation (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  diagnostic text,
  indication text,
  note text,
  statut text NOT NULL DEFAULT 'en_attente' CHECK (statut IN ('en_attente','programme','retire')),
  programmation_id uuid REFERENCES public.programmation_interventions(id) ON DELETE SET NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.attente_programmation TO authenticated;
GRANT ALL ON public.attente_programmation TO service_role;
ALTER TABLE public.attente_programmation ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX attente_programmation_un_actif ON public.attente_programmation(patient_id) WHERE statut = 'en_attente';
CREATE INDEX attente_programmation_created ON public.attente_programmation(statut, created_at);
CREATE POLICY attente_select ON public.attente_programmation FOR SELECT TO authenticated
  USING ((select public.has_any_role((select auth.uid()), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier','archiviste','secretaire']::public.app_role[])));
CREATE POLICY attente_write ON public.attente_programmation FOR ALL TO authenticated
  USING ((select public.has_any_role((select auth.uid()), ARRAY['administrateur','chirurgien','medecin_anesthesiste','secretaire']::public.app_role[])))
  WITH CHECK ((select public.has_any_role((select auth.uid()), ARRAY['administrateur','chirurgien','medecin_anesthesiste','secretaire']::public.app_role[])));
CREATE TRIGGER attente_programmation_updated BEFORE UPDATE ON public.attente_programmation FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();