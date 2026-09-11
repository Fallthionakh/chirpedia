ALTER TABLE public.traitements
  ADD COLUMN IF NOT EXISTS dosage_valeur numeric,
  ADD COLUMN IF NOT EXISTS dosage_unite text,
  ADD COLUMN IF NOT EXISTS poids_prescription numeric,
  ADD COLUMN IF NOT EXISTS dose_par_kg numeric,
  ADD COLUMN IF NOT EXISTS dose_calculee numeric,
  ADD COLUMN IF NOT EXISTS nombre_prises integer,
  ADD COLUMN IF NOT EXISTS frequence_valeur numeric,
  ADD COLUMN IF NOT EXISTS frequence_unite text,
  ADD COLUMN IF NOT EXISTS perfusion_volume_ml numeric,
  ADD COLUMN IF NOT EXISTS perfusion_duree_minutes integer,
  ADD COLUMN IF NOT EXISTS perfusion_debit_gouttes_min numeric,
  ADD COLUMN IF NOT EXISTS perfusion_ajouts jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS relais_oral jsonb,
  ADD COLUMN IF NOT EXISTS traitement_parent_id uuid REFERENCES public.traitements(id),
  ADD COLUMN IF NOT EXISTS relais_statut text NOT NULL DEFAULT 'aucun',
  ADD COLUMN IF NOT EXISTS suspended_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS suspended_by uuid,
  ADD COLUMN IF NOT EXISTS suspension_reason text;

CREATE INDEX IF NOT EXISTS idx_traitements_parent ON public.traitements(traitement_parent_id);
CREATE INDEX IF NOT EXISTS idx_traitements_suspended ON public.traitements(suspended_at) WHERE suspended_at IS NOT NULL;

CREATE OR REPLACE FUNCTION public.validate_traitement_structure()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.poids_prescription IS NOT NULL AND (NEW.poids_prescription <= 0 OR NEW.poids_prescription > 500) THEN
    RAISE EXCEPTION 'Le poids doit être compris entre 0 et 500 kg';
  END IF;
  IF NEW.dosage_valeur IS NOT NULL AND NEW.dosage_valeur <= 0 THEN
    RAISE EXCEPTION 'Le dosage doit être positif';
  END IF;
  IF NEW.dose_par_kg IS NOT NULL AND NEW.dose_par_kg <= 0 THEN
    RAISE EXCEPTION 'La dose par kilogramme doit être positive';
  END IF;
  IF NEW.dose_calculee IS NOT NULL AND NEW.dose_calculee <= 0 THEN
    RAISE EXCEPTION 'La dose calculée doit être positive';
  END IF;
  IF NEW.nombre_prises IS NOT NULL AND (NEW.nombre_prises < 1 OR NEW.nombre_prises > 24) THEN
    RAISE EXCEPTION 'Le nombre de prises doit être compris entre 1 et 24';
  END IF;
  IF NEW.frequence_unite IS NOT NULL AND NEW.frequence_unite NOT IN ('jour', 'heure', 'minute') THEN
    RAISE EXCEPTION 'Unité de fréquence invalide';
  END IF;
  IF NEW.frequence_valeur IS NOT NULL AND NEW.frequence_valeur <= 0 THEN
    RAISE EXCEPTION 'La fréquence doit être positive';
  END IF;
  IF NEW.duree_jours IS NOT NULL AND (NEW.duree_jours <= 0 OR NEW.duree_jours > 365) THEN
    RAISE EXCEPTION 'La durée doit être comprise entre 1 et 365 jours';
  END IF;
  IF NEW.perfusion_volume_ml IS NOT NULL AND NEW.perfusion_volume_ml <= 0 THEN
    RAISE EXCEPTION 'Le volume de perfusion doit être positif';
  END IF;
  IF NEW.perfusion_duree_minutes IS NOT NULL AND NEW.perfusion_duree_minutes <= 0 THEN
    RAISE EXCEPTION 'La durée de perfusion doit être positive';
  END IF;
  IF NEW.perfusion_debit_gouttes_min IS NOT NULL AND NEW.perfusion_debit_gouttes_min <= 0 THEN
    RAISE EXCEPTION 'Le débit de perfusion doit être positif';
  END IF;
  IF NEW.relais_statut NOT IN ('aucun', 'planifie', 'confirme', 'refuse') THEN
    RAISE EXCEPTION 'Statut du relais oral invalide';
  END IF;
  IF NEW.suspended_at IS NOT NULL AND nullif(btrim(NEW.suspension_reason), '') IS NULL THEN
    RAISE EXCEPTION 'Le motif de suspension est obligatoire';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_traitement_structure ON public.traitements;
CREATE TRIGGER trg_validate_traitement_structure
BEFORE INSERT OR UPDATE ON public.traitements
FOR EACH ROW EXECUTE FUNCTION public.validate_traitement_structure();