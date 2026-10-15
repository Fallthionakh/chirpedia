ALTER TABLE public.traitements ADD COLUMN IF NOT EXISTS vpa_id uuid REFERENCES public.vpa_requests(id), ADD COLUMN IF NOT EXISTS ordonnance_id uuid, ADD COLUMN IF NOT EXISTS prescription_lines jsonb;
ALTER TABLE public.prescriptions ADD COLUMN IF NOT EXISTS vpa_id uuid REFERENCES public.vpa_requests(id);
ALTER TABLE public.specialty_prescriptions ADD COLUMN IF NOT EXISTS vpa_id uuid REFERENCES public.vpa_requests(id);
CREATE INDEX IF NOT EXISTS traitements_vpa_id_idx ON public.traitements(vpa_id);
CREATE INDEX IF NOT EXISTS prescriptions_vpa_id_idx ON public.prescriptions(vpa_id);
CREATE INDEX IF NOT EXISTS specialty_prescriptions_vpa_id_idx ON public.specialty_prescriptions(vpa_id);