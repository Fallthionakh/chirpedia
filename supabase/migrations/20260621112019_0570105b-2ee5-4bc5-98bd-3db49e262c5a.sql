
DO $$
DECLARE
  t text;
  tables text[] := ARRAY[
    'patients','consultations','hospitalisations','examens','exam_files',
    'intervention_files','prescriptions','specialty_prescriptions','rendez_vous',
    'operative_reports','hospital_surveillance'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS deleted_at timestamptz', t);
    EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS deletion_reason text', t);
    EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS deleted_by uuid REFERENCES auth.users(id)', t);
    EXECUTE format('CREATE INDEX IF NOT EXISTS idx_%I_deleted_at ON public.%I(deleted_at)', t, t);
  END LOOP;
END $$;
