
ALTER TABLE public.hospitalisations
  ADD COLUMN IF NOT EXISTS numero_dossier_hospitalisation text;

CREATE UNIQUE INDEX IF NOT EXISTS hospitalisations_numero_dossier_unique
  ON public.hospitalisations (numero_dossier_hospitalisation)
  WHERE numero_dossier_hospitalisation IS NOT NULL AND deleted_at IS NULL;
