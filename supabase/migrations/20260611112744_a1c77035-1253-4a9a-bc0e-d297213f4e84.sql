
-- Add type column to consultation_diagnostics for principal/secondaire
DO $$ BEGIN
  CREATE TYPE public.diagnostic_type AS ENUM ('principal', 'secondaire');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.consultation_diagnostics
  ADD COLUMN IF NOT EXISTS type public.diagnostic_type NOT NULL DEFAULT 'principal';

-- Unique pathologie name (case-insensitive) for add-on-the-fly
CREATE UNIQUE INDEX IF NOT EXISTS pathologies_nom_lower_unique ON public.pathologies (lower(nom));
