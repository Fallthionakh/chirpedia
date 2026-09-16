ALTER TABLE public.traitement_executions
  ADD COLUMN IF NOT EXISTS statut text NOT NULL DEFAULT 'planifiee',
  ADD COLUMN IF NOT EXISTS motif_retard text,
  ADD COLUMN IF NOT EXISTS rattrapage_de timestamptz,
  ADD COLUMN IF NOT EXISTS regularise_par uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS regularise_le timestamptz;

UPDATE public.traitement_executions SET statut = 'faite' WHERE done_at IS NOT NULL AND statut = 'planifiee';

CREATE OR REPLACE FUNCTION public.validate_execution_statut()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.statut NOT IN ('planifiee','faite','faite_en_retard','rattrapee','non_administree') THEN
    RAISE EXCEPTION 'Statut d''administration invalide';
  END IF;
  IF NEW.statut IN ('faite_en_retard','rattrapee','non_administree')
     AND nullif(btrim(coalesce(NEW.motif_retard,'')), '') IS NULL THEN
    RAISE EXCEPTION 'Le motif est obligatoire pour une administration en retard';
  END IF;
  IF NEW.statut IN ('faite','faite_en_retard','rattrapee') AND NEW.done_at IS NULL THEN
    RAISE EXCEPTION 'L''heure réelle d''administration est obligatoire';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_execution_statut ON public.traitement_executions;
CREATE TRIGGER trg_validate_execution_statut
BEFORE INSERT OR UPDATE ON public.traitement_executions
FOR EACH ROW EXECUTE FUNCTION public.validate_execution_statut();