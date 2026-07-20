ALTER TABLE public.patients
  ADD COLUMN IF NOT EXISTS structure_nom text,
  ADD COLUMN IF NOT EXISTS structure_adresse text,
  ADD COLUMN IF NOT EXISTS structure_telephone text;