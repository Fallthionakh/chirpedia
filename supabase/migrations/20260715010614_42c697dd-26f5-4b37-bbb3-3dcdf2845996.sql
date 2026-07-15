-- CONSULTATIONS: garder la plus récente en_cours par patient, clôturer les autres
WITH ranked AS (
  SELECT id, patient_id, date_consultation,
         ROW_NUMBER() OVER (PARTITION BY patient_id ORDER BY date_consultation DESC, created_at DESC) rn
  FROM public.consultations WHERE statut = 'en_cours'
)
UPDATE public.consultations SET statut = 'termine'
WHERE id IN (SELECT id FROM ranked WHERE rn > 1);

CREATE UNIQUE INDEX IF NOT EXISTS consultations_one_active_per_patient
  ON public.consultations (patient_id) WHERE statut = 'en_cours';

-- VPA: garder la plus récente active par patient, annuler les autres
WITH ranked AS (
  SELECT id, patient_id,
         ROW_NUMBER() OVER (PARTITION BY patient_id ORDER BY created_at DESC) rn
  FROM public.vpa_requests WHERE statut NOT IN ('validee','non_validee','annulee','reportee')
)
UPDATE public.vpa_requests SET statut = 'annulee'
WHERE id IN (SELECT id FROM ranked WHERE rn > 1);

CREATE UNIQUE INDEX IF NOT EXISTS vpa_one_active_per_patient
  ON public.vpa_requests (patient_id)
  WHERE statut NOT IN ('validee','non_validee','annulee','reportee');

-- INTERVENTIONS: empêche deux interventions strictement identiques (même patient + même date)
DELETE FROM public.interventions a USING public.interventions b
WHERE a.ctid < b.ctid
  AND a.patient_id = b.patient_id
  AND a.date_operatoire = b.date_operatoire;

CREATE UNIQUE INDEX IF NOT EXISTS interventions_unique_patient_date
  ON public.interventions (patient_id, date_operatoire)
  WHERE date_operatoire IS NOT NULL;