-- Cleanup duplicate hospitalization for Kadam (keep the earlier one)
UPDATE public.hospitalisations
SET hospitalization_status = 'cloturee',
    date_sortie = COALESCE(date_sortie, date_entree)
WHERE id = '4f0cd544-65e8-458e-970f-f311225cfe43';

-- One active hospitalization per patient
CREATE UNIQUE INDEX IF NOT EXISTS hospitalisations_one_active_per_patient
  ON public.hospitalisations (patient_id)
  WHERE date_sortie IS NULL AND hospitalization_status <> 'cloturee';

-- One patient per bed (ignore rows without a real bed/service)
CREATE UNIQUE INDEX IF NOT EXISTS hospitalisations_one_active_per_bed
  ON public.hospitalisations (service, lit)
  WHERE date_sortie IS NULL
    AND hospitalization_status <> 'cloturee'
    AND lit IS NOT NULL AND lit <> ''
    AND service IS NOT NULL AND service <> '';