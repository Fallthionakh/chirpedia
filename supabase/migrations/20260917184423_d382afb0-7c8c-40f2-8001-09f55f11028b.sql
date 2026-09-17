ALTER TABLE public.patients
  ADD COLUMN IF NOT EXISTS resume_medical text,
  ADD COLUMN IF NOT EXISTS resume_medical_maj_le timestamptz,
  ADD COLUMN IF NOT EXISTS resume_medical_par uuid;