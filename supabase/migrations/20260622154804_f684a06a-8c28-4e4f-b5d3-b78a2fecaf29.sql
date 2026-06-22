ALTER TABLE public.consultations
  ADD COLUMN IF NOT EXISTS motif_modification text;

ALTER TABLE public.hospitalisations
  ADD COLUMN IF NOT EXISTS modifie_le timestamptz,
  ADD COLUMN IF NOT EXISTS modifie_par uuid,
  ADD COLUMN IF NOT EXISTS motif_modification text;

CREATE OR REPLACE FUNCTION public.set_consultation_modifie()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.modifie_le := now();
  NEW.modifie_par := auth.uid();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_consultations_modifie ON public.consultations;
CREATE TRIGGER trg_consultations_modifie
  BEFORE UPDATE ON public.consultations
  FOR EACH ROW EXECUTE FUNCTION public.set_consultation_modifie();

CREATE OR REPLACE FUNCTION public.set_hospitalisation_modifie()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.modifie_le := now();
  NEW.modifie_par := auth.uid();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_hospitalisations_modifie ON public.hospitalisations;
CREATE TRIGGER trg_hospitalisations_modifie
  BEFORE UPDATE ON public.hospitalisations
  FOR EACH ROW EXECUTE FUNCTION public.set_hospitalisation_modifie();