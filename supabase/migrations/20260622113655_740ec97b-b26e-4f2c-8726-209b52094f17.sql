
ALTER TABLE public.patients DROP CONSTRAINT IF EXISTS patients_tranche_age_check;
ALTER TABLE public.patients ADD CONSTRAINT patients_tranche_age_check CHECK (tranche_age IS NULL OR tranche_age = ANY (ARRAY['0_28j','29j_35m','3_6a','7_11a','12_15a','0j_15a']));

ALTER TABLE public.prescriptions DROP CONSTRAINT IF EXISTS prescriptions_decision_vpa_check;
ALTER TABLE public.prescriptions ADD CONSTRAINT prescriptions_decision_vpa_check CHECK (decision_vpa IS NULL OR decision_vpa = ANY (ARRAY['apte','non_apte','encours']));

ALTER TABLE public.prescriptions ADD COLUMN IF NOT EXISTS anesthesiste_vpa text;
