ALTER TABLE public.programmation_interventions
  ADD COLUMN IF NOT EXISTS diagnostic text,
  ADD COLUMN IF NOT EXISTS indication text;