
-- 1) Hospitalisations: ajouter devenir
ALTER TABLE public.hospitalisations
  ADD COLUMN IF NOT EXISTS devenir devenir_patient,
  ADD COLUMN IF NOT EXISTS devenir_commentaire text;

-- 2) Table examens
CREATE TYPE examen_type AS ENUM ('radiographie','scanner','irm','echographie','laboratoire','ecg','autre');

CREATE TABLE public.examens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  date_examen date NOT NULL DEFAULT CURRENT_DATE,
  type examen_type NOT NULL DEFAULT 'autre',
  titre text NOT NULL,
  description text,
  fichier_path text,
  fichier_nom text,
  fichier_mime text,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.examens TO authenticated;
GRANT ALL ON public.examens TO service_role;

ALTER TABLE public.examens ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Examens lisibles" ON public.examens FOR SELECT TO authenticated USING (true);
CREATE POLICY "Examens gérables" ON public.examens FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TRIGGER trg_examens_updated BEFORE UPDATE ON public.examens
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX idx_examens_patient ON public.examens(patient_id, date_examen DESC);

-- 3) Storage policies pour le bucket 'examens' (le bucket est créé séparément via l'outil)
CREATE POLICY "Examens storage read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'examens');
CREATE POLICY "Examens storage insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'examens');
CREATE POLICY "Examens storage update" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'examens');
CREATE POLICY "Examens storage delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'examens');
