ALTER TABLE public.consultations ADD COLUMN IF NOT EXISTS poids numeric;
ALTER TABLE public.hospital_surveillance ADD COLUMN IF NOT EXISTS poids numeric;

CREATE OR REPLACE FUNCTION public.validate_poids()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.poids IS NOT NULL AND (NEW.poids <= 0 OR NEW.poids > 500) THEN
    RAISE EXCEPTION 'Le poids doit être compris entre 0 et 500 kg';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_poids_consultations ON public.consultations;
CREATE TRIGGER trg_validate_poids_consultations BEFORE INSERT OR UPDATE ON public.consultations
FOR EACH ROW EXECUTE FUNCTION public.validate_poids();

DROP TRIGGER IF EXISTS trg_validate_poids_surveillance ON public.hospital_surveillance;
CREATE TRIGGER trg_validate_poids_surveillance BEFORE INSERT OR UPDATE ON public.hospital_surveillance
FOR EACH ROW EXECUTE FUNCTION public.validate_poids();