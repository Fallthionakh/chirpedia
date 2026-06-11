
-- Types
DO $$ BEGIN
  CREATE TYPE public.rdv_type AS ENUM ('consultation','hospitalisation','intervention','autre');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.rdv_statut AS ENUM ('prevu','annule','reporte','honore');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.prog_statut AS ENUM ('programme','annule','reporte','realise');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- rendez_vous
CREATE TABLE IF NOT EXISTS public.rendez_vous (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  date_rdv date NOT NULL,
  heure_rdv time,
  motif text,
  type public.rdv_type NOT NULL DEFAULT 'consultation',
  statut public.rdv_statut NOT NULL DEFAULT 'prevu',
  commentaire text,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.rendez_vous TO authenticated;
GRANT ALL ON public.rendez_vous TO service_role;
ALTER TABLE public.rendez_vous ENABLE ROW LEVEL SECURITY;
CREATE POLICY "rdv_select_auth" ON public.rendez_vous FOR SELECT TO authenticated USING (true);
CREATE POLICY "rdv_insert_auth" ON public.rendez_vous FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "rdv_update_auth" ON public.rendez_vous FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "rdv_delete_auth" ON public.rendez_vous FOR DELETE TO authenticated USING (true);
CREATE INDEX IF NOT EXISTS rdv_date_idx ON public.rendez_vous(date_rdv);
CREATE TRIGGER rdv_updated BEFORE UPDATE ON public.rendez_vous FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- types_interventions
CREATE TABLE IF NOT EXISTS public.types_interventions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nom text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS types_interventions_nom_uidx ON public.types_interventions (lower(nom));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.types_interventions TO authenticated;
GRANT ALL ON public.types_interventions TO service_role;
ALTER TABLE public.types_interventions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ti_select_auth" ON public.types_interventions FOR SELECT TO authenticated USING (true);
CREATE POLICY "ti_insert_auth" ON public.types_interventions FOR INSERT TO authenticated WITH CHECK (true);

-- programmation_interventions
CREATE TABLE IF NOT EXISTS public.programmation_interventions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  date_prevue date NOT NULL,
  heure_prevue time,
  type_intervention text NOT NULL,
  chirurgien text,
  salle text,
  statut public.prog_statut NOT NULL DEFAULT 'programme',
  commentaire text,
  intervention_id uuid REFERENCES public.interventions(id) ON DELETE SET NULL,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.programmation_interventions TO authenticated;
GRANT ALL ON public.programmation_interventions TO service_role;
ALTER TABLE public.programmation_interventions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "prog_select_auth" ON public.programmation_interventions FOR SELECT TO authenticated USING (true);
CREATE POLICY "prog_insert_auth" ON public.programmation_interventions FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "prog_update_auth" ON public.programmation_interventions FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "prog_delete_auth" ON public.programmation_interventions FOR DELETE TO authenticated USING (true);
CREATE INDEX IF NOT EXISTS prog_date_idx ON public.programmation_interventions(date_prevue);
CREATE TRIGGER prog_updated BEFORE UPDATE ON public.programmation_interventions FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
