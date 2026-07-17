
CREATE INDEX IF NOT EXISTS idx_consultations_date ON public.consultations(date_consultation) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_consultations_patient_date ON public.consultations(patient_id, date_consultation) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_consultations_patient ON public.consultations(patient_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_hospitalisations_date_entree ON public.hospitalisations(date_entree) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_hospitalisations_patient ON public.hospitalisations(patient_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_interventions_date ON public.interventions(date_operatoire) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_interventions_patient ON public.interventions(patient_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_patients_created ON public.patients(created_at) WHERE deleted_at IS NULL;
ANALYZE public.consultations;
ANALYZE public.hospitalisations;
ANALYZE public.interventions;
ANALYZE public.patients;
