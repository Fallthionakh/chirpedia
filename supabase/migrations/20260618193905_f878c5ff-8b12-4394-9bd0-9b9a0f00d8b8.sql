
CREATE TABLE public.operative_reports (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  intervention_id UUID NOT NULL REFERENCES public.interventions(id) ON DELETE CASCADE,
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  report_date DATE NOT NULL DEFAULT CURRENT_DATE,
  surgeon TEXT,
  assistants TEXT,
  anesthetist TEXT,
  preoperative_diagnosis TEXT,
  postoperative_diagnosis TEXT,
  indication TEXT,
  procedure_type TEXT,
  operative_description TEXT,
  incidents TEXT,
  complications TEXT,
  specimens TEXT,
  drains TEXT,
  postoperative_instructions TEXT,
  conclusion TEXT,
  signature TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_operative_reports_intervention ON public.operative_reports(intervention_id);
CREATE INDEX idx_operative_reports_patient ON public.operative_reports(patient_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.operative_reports TO authenticated;
GRANT ALL ON public.operative_reports TO service_role;
ALTER TABLE public.operative_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "CRO lisibles" ON public.operative_reports FOR SELECT TO authenticated USING (true);
CREATE POLICY "CRO gérables" ON public.operative_reports FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE TRIGGER trg_operative_reports_updated BEFORE UPDATE ON public.operative_reports FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.intervention_files (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  intervention_id UUID NOT NULL REFERENCES public.interventions(id) ON DELETE CASCADE,
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  file_type TEXT,
  file_path TEXT NOT NULL,
  uploaded_by UUID REFERENCES auth.users(id),
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_intervention_files_intervention ON public.intervention_files(intervention_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.intervention_files TO authenticated;
GRANT ALL ON public.intervention_files TO service_role;
ALTER TABLE public.intervention_files ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Fichiers interv lisibles" ON public.intervention_files FOR SELECT TO authenticated USING (true);
CREATE POLICY "Fichiers interv gérables" ON public.intervention_files FOR ALL TO authenticated USING (true) WITH CHECK (true);
