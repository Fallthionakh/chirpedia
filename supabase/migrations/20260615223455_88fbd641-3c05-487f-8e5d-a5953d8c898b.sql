
CREATE TABLE public.hospital_surveillance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospitalisation_id uuid NOT NULL REFERENCES public.hospitalisations(id) ON DELETE CASCADE,
  observation_date timestamptz NOT NULL DEFAULT now(),
  systolic_bp integer,
  diastolic_bp integer,
  temperature numeric(4,1),
  pulse integer,
  respiratory_rate integer,
  urine_output integer,
  observations text,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.hospital_surveillance TO authenticated;
GRANT ALL ON public.hospital_surveillance TO service_role;

ALTER TABLE public.hospital_surveillance ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Surveillance lisibles" ON public.hospital_surveillance FOR SELECT TO authenticated USING (true);
CREATE POLICY "Surveillance gérables" ON public.hospital_surveillance FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE INDEX idx_surveillance_hosp ON public.hospital_surveillance(hospitalisation_id, observation_date);

ALTER TABLE public.hospitalisations
  ADD COLUMN IF NOT EXISTS discharge_date date,
  ADD COLUMN IF NOT EXISTS discharge_time time,
  ADD COLUMN IF NOT EXISTS discharge_reason text,
  ADD COLUMN IF NOT EXISTS discharge_summary text,
  ADD COLUMN IF NOT EXISTS discharge_treatment text,
  ADD COLUMN IF NOT EXISTS hospitalization_status text NOT NULL DEFAULT 'en_cours',
  ADD COLUMN IF NOT EXISTS closed_at timestamptz;
