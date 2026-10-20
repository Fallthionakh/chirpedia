ALTER TABLE public.interventions ADD COLUMN IF NOT EXISTS temps_numero integer NOT NULL DEFAULT 1;
ALTER TABLE public.interventions ADD COLUMN IF NOT EXISTS temps_groupe_id uuid;