DROP POLICY IF EXISTS "consultations_select" ON public.consultations;
CREATE POLICY "consultations_select" ON public.consultations FOR SELECT TO authenticated
USING (has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','archiviste','ssi']::app_role[]));

DROP POLICY IF EXISTS "hospi_select" ON public.hospitalisations;
CREATE POLICY "hospi_select" ON public.hospitalisations FOR SELECT TO authenticated
USING (has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier','secretaire','archiviste','ssi']::app_role[]));

DROP POLICY IF EXISTS "Patients lisibles par roles" ON public.patients;
CREATE POLICY "Patients lisibles par roles" ON public.patients FOR SELECT TO authenticated
USING (has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier','technicien_radiologie','secretaire','archiviste','ssi']::app_role[]));

DROP POLICY IF EXISTS "cdiag_select" ON public.consultation_diagnostics;
CREATE POLICY "cdiag_select" ON public.consultation_diagnostics FOR SELECT TO authenticated
USING (has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','archiviste','ssi']::app_role[]));

DROP POLICY IF EXISTS "interv_select" ON public.interventions;
CREATE POLICY "interv_select" ON public.interventions FOR SELECT TO authenticated
USING (has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','archiviste','ssi']::app_role[]));