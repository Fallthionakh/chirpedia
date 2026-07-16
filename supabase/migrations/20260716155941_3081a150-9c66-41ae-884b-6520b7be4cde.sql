
-- Ajout N° VPA (séquence) et date de validation, remplis automatiquement lorsque la décision passe à "validee"
CREATE SEQUENCE IF NOT EXISTS public.vpa_numero_seq START 1;
GRANT USAGE, SELECT ON SEQUENCE public.vpa_numero_seq TO authenticated, service_role;

ALTER TABLE public.vpa_requests
  ADD COLUMN IF NOT EXISTS numero_vpa integer,
  ADD COLUMN IF NOT EXISTS date_validation_vpa date;

CREATE UNIQUE INDEX IF NOT EXISTS vpa_requests_numero_vpa_key
  ON public.vpa_requests(numero_vpa) WHERE numero_vpa IS NOT NULL;

CREATE OR REPLACE FUNCTION public.vpa_assign_numero_on_validation()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.decision = 'validee' AND (OLD.decision IS DISTINCT FROM 'validee' OR OLD.decision IS NULL) THEN
    IF NEW.numero_vpa IS NULL THEN
      NEW.numero_vpa := nextval('public.vpa_numero_seq')::int;
    END IF;
    IF NEW.date_validation_vpa IS NULL THEN
      NEW.date_validation_vpa := COALESCE(NEW.date_realisation_vpa, CURRENT_DATE);
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_vpa_assign_numero ON public.vpa_requests;
CREATE TRIGGER trg_vpa_assign_numero
BEFORE INSERT OR UPDATE OF decision ON public.vpa_requests
FOR EACH ROW EXECUTE FUNCTION public.vpa_assign_numero_on_validation();

-- Rétro-remplissage des VPA déjà validées
UPDATE public.vpa_requests
SET numero_vpa = nextval('public.vpa_numero_seq')::int
WHERE decision = 'validee' AND numero_vpa IS NULL;

UPDATE public.vpa_requests
SET date_validation_vpa = COALESCE(date_realisation_vpa, rdv_date, created_at::date)
WHERE decision = 'validee' AND date_validation_vpa IS NULL;
