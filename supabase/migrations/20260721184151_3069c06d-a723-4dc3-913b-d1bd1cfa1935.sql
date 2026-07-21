
ALTER TABLE public.programmation_interventions
  ADD COLUMN IF NOT EXISTS express boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS numero_vpa_texte text;
