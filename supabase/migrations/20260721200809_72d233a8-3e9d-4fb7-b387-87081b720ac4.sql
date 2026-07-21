
DROP INDEX IF EXISTS public.hospitalisations_one_active_per_patient;
CREATE UNIQUE INDEX hospitalisations_one_active_per_patient
  ON public.hospitalisations (patient_id)
  WHERE date_sortie IS NULL
    AND hospitalization_status <> 'cloturee'
    AND deleted_at IS NULL
    AND pending_admission = false;
