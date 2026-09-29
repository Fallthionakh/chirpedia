ALTER TABLE public.hospitalisations DROP CONSTRAINT IF EXISTS hospitalisations_type_sejour_check;
ALTER TABLE public.hospitalisations ADD CONSTRAINT hospitalisations_type_sejour_check
  CHECK (type_sejour = ANY (ARRAY['hospitalisation'::text, 'observation'::text, 'express'::text]));