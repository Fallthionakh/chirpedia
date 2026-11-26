DROP POLICY IF EXISTS cdiag_select ON public.consultation_diagnostics;
DROP POLICY IF EXISTS cdiag_write ON public.consultation_diagnostics;
CREATE POLICY cdiag_select ON public.consultation_diagnostics FOR SELECT TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','archiviste','ssi']::public.app_role[]));
CREATE POLICY cdiag_write ON public.consultation_diagnostics FOR ALL TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste']::public.app_role[]))
WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste']::public.app_role[]));

DROP POLICY IF EXISTS examens_select ON public.examens;
DROP POLICY IF EXISTS examens_write ON public.examens;
CREATE POLICY examens_select ON public.examens FOR SELECT TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier','technicien_radiologie','archiviste']::public.app_role[]));
CREATE POLICY examens_write ON public.examens FOR ALL TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','technicien_radiologie']::public.app_role[]))
WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','technicien_radiologie']::public.app_role[]));

DROP POLICY IF EXISTS presc_select ON public.prescriptions;
DROP POLICY IF EXISTS presc_insert ON public.prescriptions;
DROP POLICY IF EXISTS presc_update ON public.prescriptions;
CREATE POLICY presc_select ON public.prescriptions FOR SELECT TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier','archiviste']::public.app_role[]));
CREATE POLICY presc_insert ON public.prescriptions FOR INSERT TO authenticated
WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste']::public.app_role[]) AND auth.uid() = created_by);
CREATE POLICY presc_update ON public.prescriptions FOR UPDATE TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste']::public.app_role[]))
WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste']::public.app_role[]));

DROP POLICY IF EXISTS patients_update ON public.patients;
CREATE POLICY patients_update ON public.patients FOR UPDATE TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','secretaire']::public.app_role[]))
WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','secretaire']::public.app_role[]));