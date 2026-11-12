DROP POLICY IF EXISTS "medicaments_catalogue_insert" ON public.medicaments_catalogue;
CREATE POLICY "medicaments_catalogue_insert" ON public.medicaments_catalogue FOR INSERT TO authenticated
WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier']::public.app_role[]));

DROP POLICY IF EXISTS "insert plan generale" ON public.vpa_plan_generale_options;
CREATE POLICY "insert plan generale" ON public.vpa_plan_generale_options FOR INSERT TO authenticated
WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste']::public.app_role[]));
DROP POLICY IF EXISTS "insert plan lr" ON public.vpa_plan_locoregionale_options;
CREATE POLICY "insert plan lr" ON public.vpa_plan_locoregionale_options FOR INSERT TO authenticated
WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste']::public.app_role[]));

DROP POLICY IF EXISTS "types_insert_auth" ON public.patient_document_types;
CREATE POLICY "types_insert_auth" ON public.patient_document_types FOR INSERT TO authenticated
WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier','technicien_radiologie','secretaire','archiviste','ssi']::public.app_role[]));

DROP POLICY IF EXISTS "ai_select" ON public.actes_infirmiers;
CREATE POLICY "ai_select" ON public.actes_infirmiers FOR SELECT TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier','technicien_radiologie','secretaire','archiviste','ssi']::public.app_role[]));

DROP POLICY IF EXISTS "Patients créés par connectés" ON public.patients;
CREATE POLICY "Patients créés par connectés" ON public.patients FOR INSERT TO authenticated
WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier','technicien_radiologie','secretaire','archiviste','ssi']::public.app_role[]));

DROP POLICY IF EXISTS "lab_ref read" ON public.lab_references;
CREATE POLICY "lab_ref read" ON public.lab_references FOR SELECT TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier','technicien_radiologie','secretaire','archiviste','ssi']::public.app_role[]));

DROP POLICY IF EXISTS "consignes_update" ON public.patient_consignes;
CREATE POLICY "consignes_update" ON public.patient_consignes FOR UPDATE TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier']::public.app_role[]))
WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier']::public.app_role[]));
DROP POLICY IF EXISTS "consignes_insert" ON public.patient_consignes;
CREATE POLICY "consignes_insert" ON public.patient_consignes FOR INSERT TO authenticated
WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier']::public.app_role[]));
DROP POLICY IF EXISTS "consignes_select" ON public.patient_consignes;
CREATE POLICY "consignes_select" ON public.patient_consignes FOR SELECT TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier','technicien_radiologie','secretaire','archiviste','ssi']::public.app_role[]));

DROP POLICY IF EXISTS "Archives lisibles par les utilisateurs connectés" ON public.archives_consultations;
CREATE POLICY "Archives lisibles par les utilisateurs connectés" ON public.archives_consultations FOR SELECT TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','secretaire','archiviste','ssi']::public.app_role[]));

DROP POLICY IF EXISTS "vh_insert" ON public.vpa_history;
CREATE POLICY "vh_insert" ON public.vpa_history FOR INSERT TO authenticated
WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier','secretaire']::public.app_role[]));