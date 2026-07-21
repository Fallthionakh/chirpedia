
CREATE OR REPLACE FUNCTION public.cascade_soft_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  child_table text;
  parent_col  text;
  parent_val  uuid := NEW.id;
  reason      text := COALESCE(NEW.deletion_reason, 'Cascade');
  actor       uuid := COALESCE(NEW.deleted_by, auth.uid());
  ts          timestamptz := COALESCE(NEW.deleted_at, now());
  children    text[] := TG_ARGV[0]::text[];
  i           int;
BEGIN
  IF OLD.deleted_at IS NOT NULL OR NEW.deleted_at IS NULL THEN
    RETURN NEW;
  END IF;

  FOR i IN 1..array_length(children, 1) LOOP
    child_table := split_part(children[i], ':', 1);
    parent_col  := split_part(children[i], ':', 2);
    EXECUTE format(
      'UPDATE public.%I SET deleted_at = $1, deletion_reason = COALESCE(deletion_reason, $2), deleted_by = COALESCE(deleted_by, $3) WHERE %I = $4 AND deleted_at IS NULL',
      child_table, parent_col
    ) USING ts, 'Cascade: ' || reason, actor, parent_val;
  END LOOP;

  INSERT INTO public.audit_log(user_id, action, table_name, row_id, details)
  VALUES (actor, 'cascade_soft_delete', TG_TABLE_NAME, parent_val,
          jsonb_build_object('children', children, 'reason', reason));
  RETURN NEW;
END;
$$;

-- Patients: cascade to all patient-scoped records
DROP TRIGGER IF EXISTS trg_cascade_delete_patients ON public.patients;
CREATE TRIGGER trg_cascade_delete_patients
AFTER UPDATE OF deleted_at ON public.patients
FOR EACH ROW
EXECUTE FUNCTION public.cascade_soft_delete(
  '{consultations:patient_id,hospitalisations:patient_id,interventions:patient_id,vpa_requests:patient_id,rendez_vous:patient_id,patient_documents:patient_id,examens:patient_id,exam_files:patient_id,prescriptions:patient_id,specialty_prescriptions:patient_id,programmation_interventions:patient_id,traitements:patient_id,operative_reports:patient_id,intervention_files:patient_id}'
);

DROP TRIGGER IF EXISTS trg_cascade_delete_consultations ON public.consultations;
CREATE TRIGGER trg_cascade_delete_consultations
AFTER UPDATE OF deleted_at ON public.consultations
FOR EACH ROW
EXECUTE FUNCTION public.cascade_soft_delete(
  '{prescriptions:consultation_id,specialty_prescriptions:consultation_id,traitements:consultation_id,vpa_requests:consultation_id}'
);

DROP TRIGGER IF EXISTS trg_cascade_delete_hospitalisations ON public.hospitalisations;
CREATE TRIGGER trg_cascade_delete_hospitalisations
AFTER UPDATE OF deleted_at ON public.hospitalisations
FOR EACH ROW
EXECUTE FUNCTION public.cascade_soft_delete(
  '{hospital_surveillance:hospitalisation_id,prescriptions:hospitalisation_id,specialty_prescriptions:hospitalisation_id,traitements:hospitalisation_id,interventions:hospitalisation_id}'
);

DROP TRIGGER IF EXISTS trg_cascade_delete_interventions ON public.interventions;
CREATE TRIGGER trg_cascade_delete_interventions
AFTER UPDATE OF deleted_at ON public.interventions
FOR EACH ROW
EXECUTE FUNCTION public.cascade_soft_delete(
  '{intervention_files:intervention_id,operative_reports:intervention_id,programmation_interventions:intervention_id}'
);
