
-- 1. Colonnes soft-delete manquantes
ALTER TABLE public.interventions
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz,
  ADD COLUMN IF NOT EXISTS deletion_reason text,
  ADD COLUMN IF NOT EXISTS deleted_by uuid;

ALTER TABLE public.programmation_interventions
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz,
  ADD COLUMN IF NOT EXISTS deletion_reason text,
  ADD COLUMN IF NOT EXISTS deleted_by uuid;

ALTER TABLE public.vpa_requests
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz,
  ADD COLUMN IF NOT EXISTS deletion_reason text,
  ADD COLUMN IF NOT EXISTS deleted_by uuid;

-- 2. Trigger d'audit unifié
CREATE OR REPLACE FUNCTION public.log_soft_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _patient uuid;
BEGIN
  IF OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
    BEGIN
      _patient := (to_jsonb(NEW) ->> 'patient_id')::uuid;
    EXCEPTION WHEN OTHERS THEN
      _patient := NULL;
    END;

    INSERT INTO public.audit_log(user_id, action, table_name, row_id, details)
    VALUES (
      COALESCE(auth.uid(), NEW.deleted_by),
      'soft_delete',
      TG_TABLE_NAME,
      NEW.id,
      jsonb_build_object(
        'reason', NEW.deletion_reason,
        'patient_id', _patient,
        'deleted_at', NEW.deleted_at
      )
    );
  END IF;
  RETURN NEW;
END;
$$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['consultations','hospitalisations','interventions','programmation_interventions','vpa_requests']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%1$s_soft_delete_audit ON public.%1$s', t);
    EXECUTE format('CREATE TRIGGER trg_%1$s_soft_delete_audit AFTER UPDATE OF deleted_at ON public.%1$s FOR EACH ROW EXECUTE FUNCTION public.log_soft_delete()', t);
  END LOOP;
END $$;

-- 3. Recréer les index uniques en excluant les supprimés
DROP INDEX IF EXISTS public.consultations_one_active_per_patient;
CREATE UNIQUE INDEX consultations_one_active_per_patient
  ON public.consultations (patient_id)
  WHERE statut = 'en_cours' AND deleted_at IS NULL;

DROP INDEX IF EXISTS public.hospitalisations_one_active_per_patient;
CREATE UNIQUE INDEX hospitalisations_one_active_per_patient
  ON public.hospitalisations (patient_id)
  WHERE date_sortie IS NULL AND hospitalization_status <> 'cloturee' AND deleted_at IS NULL;

DROP INDEX IF EXISTS public.hospitalisations_one_active_per_bed;
CREATE UNIQUE INDEX hospitalisations_one_active_per_bed
  ON public.hospitalisations (service, lit)
  WHERE date_sortie IS NULL
    AND hospitalization_status <> 'cloturee'
    AND lit IS NOT NULL AND lit <> ''
    AND service IS NOT NULL AND service <> ''
    AND deleted_at IS NULL;

DROP INDEX IF EXISTS public.interventions_unique_patient_date;
CREATE UNIQUE INDEX interventions_unique_patient_date
  ON public.interventions (patient_id, date_operatoire)
  WHERE date_operatoire IS NOT NULL AND deleted_at IS NULL;

DROP INDEX IF EXISTS public.vpa_one_active_per_patient;
CREATE UNIQUE INDEX vpa_one_active_per_patient
  ON public.vpa_requests (patient_id)
  WHERE statut NOT IN ('validee','non_validee','annulee','reportee') AND deleted_at IS NULL;
