
-- Add 'I' (indéterminé) to sexe_type enum
ALTER TYPE public.sexe_type ADD VALUE IF NOT EXISTS 'I';

-- Add 'inconnu' tranche d'âge
ALTER TABLE public.patients DROP CONSTRAINT IF EXISTS patients_tranche_age_check;
ALTER TABLE public.patients ADD CONSTRAINT patients_tranche_age_check
  CHECK (tranche_age IS NULL OR tranche_age = ANY (ARRAY['0_28j','29j_35m','3_6a','7_11a','12_15a','0j_15a','inconnu']));

-- Add date_premiere_consultation to consultations
ALTER TABLE public.consultations
  ADD COLUMN IF NOT EXISTS date_premiere_consultation DATE;
