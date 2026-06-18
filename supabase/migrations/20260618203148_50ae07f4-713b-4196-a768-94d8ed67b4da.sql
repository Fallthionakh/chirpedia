
CREATE TABLE public.specialty_prescriptions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  consultation_id UUID REFERENCES public.consultations(id) ON DELETE SET NULL,
  hospitalisation_id UUID REFERENCES public.hospitalisations(id) ON DELETE SET NULL,
  kind TEXT NOT NULL CHECK (kind IN ('platre','kine','dilatation')),
  diagnostic TEXT,
  indication TEXT,
  segment TEXT,
  type_prescription TEXT,
  intervention_type TEXT,
  sessions_count INTEGER,
  frequency TEXT,
  site TEXT,
  instructions TEXT,
  observations TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  prescription_date DATE NOT NULL DEFAULT CURRENT_DATE,
  realization_date DATE,
  prescribing_doctor TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_specialty_prescriptions_patient ON public.specialty_prescriptions(patient_id);
CREATE INDEX idx_specialty_prescriptions_kind ON public.specialty_prescriptions(kind);
CREATE INDEX idx_specialty_prescriptions_date ON public.specialty_prescriptions(prescription_date DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.specialty_prescriptions TO authenticated;
GRANT ALL ON public.specialty_prescriptions TO service_role;

ALTER TABLE public.specialty_prescriptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated read specialty prescriptions"
  ON public.specialty_prescriptions FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated write specialty prescriptions"
  ON public.specialty_prescriptions FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TRIGGER update_specialty_prescriptions_updated_at
  BEFORE UPDATE ON public.specialty_prescriptions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
