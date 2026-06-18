
-- Patients: make date_naissance nullable + add tranche_age
ALTER TABLE public.patients ALTER COLUMN date_naissance DROP NOT NULL;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS tranche_age TEXT;
ALTER TABLE public.patients DROP CONSTRAINT IF EXISTS patients_tranche_age_check;
ALTER TABLE public.patients ADD CONSTRAINT patients_tranche_age_check
  CHECK (tranche_age IS NULL OR tranche_age IN ('0_28j','29j_35m','3_6a','7_11a','12_15a'));
ALTER TABLE public.patients DROP CONSTRAINT IF EXISTS patients_age_present_check;
ALTER TABLE public.patients ADD CONSTRAINT patients_age_present_check
  CHECK (date_naissance IS NOT NULL OR tranche_age IS NOT NULL);

-- exam_files: multiple files per examen
CREATE TABLE IF NOT EXISTS public.exam_files (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  exam_id UUID NOT NULL REFERENCES public.examens(id) ON DELETE CASCADE,
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  file_type TEXT,
  file_path TEXT NOT NULL,
  uploaded_by UUID REFERENCES auth.users(id),
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_exam_files_exam ON public.exam_files(exam_id);
CREATE INDEX IF NOT EXISTS idx_exam_files_patient ON public.exam_files(patient_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.exam_files TO authenticated;
GRANT ALL ON public.exam_files TO service_role;

ALTER TABLE public.exam_files ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated read exam_files" ON public.exam_files
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated write exam_files" ON public.exam_files
  FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated update exam_files" ON public.exam_files
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Authenticated delete exam_files" ON public.exam_files
  FOR DELETE TO authenticated USING (true);
