CREATE TABLE IF NOT EXISTS public.patients_noms_avant_majuscules (
  patient_id uuid PRIMARY KEY,
  prenom text,
  nom text,
  saved_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.patients_noms_avant_majuscules TO service_role;
ALTER TABLE public.patients_noms_avant_majuscules ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.patients_noms_avant_majuscules IS 'Backup of patient names as written before they were forced to upper case; no app access.';

INSERT INTO public.patients_noms_avant_majuscules (patient_id, prenom, nom)
SELECT id, prenom, nom FROM public.patients
WHERE prenom IS DISTINCT FROM upper(prenom) OR nom IS DISTINCT FROM upper(nom)
ON CONFLICT (patient_id) DO NOTHING;

ALTER TABLE public.patients DISABLE TRIGGER trg_patients_updated;
UPDATE public.patients SET prenom = upper(prenom), nom = upper(nom)
WHERE prenom IS DISTINCT FROM upper(prenom) OR nom IS DISTINCT FROM upper(nom);
ALTER TABLE public.patients ENABLE TRIGGER trg_patients_updated;

CREATE OR REPLACE FUNCTION public.force_patient_name_upper()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.prenom := upper(NEW.prenom);
  NEW.nom := upper(NEW.nom);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_patients_name_upper ON public.patients;
CREATE TRIGGER trg_patients_name_upper
BEFORE INSERT OR UPDATE OF prenom, nom ON public.patients
FOR EACH ROW EXECUTE FUNCTION public.force_patient_name_upper();