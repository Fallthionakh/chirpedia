DROP POLICY IF EXISTS "read plan generale" ON public.vpa_plan_generale_options;
CREATE POLICY "read plan generale" ON public.vpa_plan_generale_options FOR SELECT TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','infirmier','secretaire','medecin_anesthesiste','technicien_radiologie','archiviste','ssi']::public.app_role[]));
DROP POLICY IF EXISTS "read plan lr" ON public.vpa_plan_locoregionale_options;
CREATE POLICY "read plan lr" ON public.vpa_plan_locoregionale_options FOR SELECT TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','infirmier','secretaire','medecin_anesthesiste','technicien_radiologie','archiviste','ssi']::public.app_role[]));
DROP POLICY IF EXISTS "types_select_auth" ON public.patient_document_types;
CREATE POLICY "types_select_auth" ON public.patient_document_types FOR SELECT TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','infirmier','secretaire','medecin_anesthesiste','technicien_radiologie','archiviste','ssi']::public.app_role[]));