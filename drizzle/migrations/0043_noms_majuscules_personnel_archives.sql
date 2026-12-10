CREATE TABLE IF NOT EXISTS public.noms_avant_majuscules (
  table_name text NOT NULL,
  row_id uuid NOT NULL,
  prenom text,
  nom text,
  saved_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (table_name, row_id)
);
GRANT ALL ON public.noms_avant_majuscules TO service_role;
ALTER TABLE public.noms_avant_majuscules ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.noms_avant_majuscules IS 'Backup of staff and archive names as written before they were forced to upper case; no app access.';

INSERT INTO public.noms_avant_majuscules (table_name, row_id, prenom, nom)
SELECT 'profiles', id, prenom, nom FROM public.profiles WHERE prenom IS DISTINCT FROM upper(prenom) OR nom IS DISTINCT FROM upper(nom)
UNION ALL SELECT 'rh_agents', id, prenom, nom FROM public.rh_agents WHERE prenom IS DISTINCT FROM upper(prenom) OR nom IS DISTINCT FROM upper(nom)
UNION ALL SELECT 'archives_consultations', id, prenom, nom FROM public.archives_consultations WHERE prenom IS DISTINCT FROM upper(prenom) OR nom IS DISTINCT FROM upper(nom)
ON CONFLICT DO NOTHING;

ALTER TABLE public.profiles DISABLE TRIGGER trg_profiles_updated;
UPDATE public.profiles SET prenom = upper(prenom), nom = upper(nom) WHERE prenom IS DISTINCT FROM upper(prenom) OR nom IS DISTINCT FROM upper(nom);
ALTER TABLE public.profiles ENABLE TRIGGER trg_profiles_updated;

ALTER TABLE public.rh_agents DISABLE TRIGGER rh_agents_updated;
UPDATE public.rh_agents SET prenom = upper(prenom), nom = upper(nom) WHERE prenom IS DISTINCT FROM upper(prenom) OR nom IS DISTINCT FROM upper(nom);
ALTER TABLE public.rh_agents ENABLE TRIGGER rh_agents_updated;

ALTER TABLE public.archives_consultations DISABLE TRIGGER update_archives_consultations_updated_at;
UPDATE public.archives_consultations SET prenom = upper(prenom), nom = upper(nom) WHERE prenom IS DISTINCT FROM upper(prenom) OR nom IS DISTINCT FROM upper(nom);
ALTER TABLE public.archives_consultations ENABLE TRIGGER update_archives_consultations_updated_at;

DROP TRIGGER IF EXISTS trg_profiles_name_upper ON public.profiles;
CREATE TRIGGER trg_profiles_name_upper BEFORE INSERT OR UPDATE OF prenom, nom ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.force_patient_name_upper();
DROP TRIGGER IF EXISTS trg_rh_agents_name_upper ON public.rh_agents;
CREATE TRIGGER trg_rh_agents_name_upper BEFORE INSERT OR UPDATE OF prenom, nom ON public.rh_agents
FOR EACH ROW EXECUTE FUNCTION public.force_patient_name_upper();
DROP TRIGGER IF EXISTS trg_archives_name_upper ON public.archives_consultations;
CREATE TRIGGER trg_archives_name_upper BEFORE INSERT OR UPDATE OF prenom, nom ON public.archives_consultations
FOR EACH ROW EXECUTE FUNCTION public.force_patient_name_upper();