
-- Helper: check if user has any of the given roles
CREATE OR REPLACE FUNCTION public.has_any_role(_user_id uuid, _roles app_role[])
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = ANY(_roles)
  )
$$;

-- ============ CONSULTATIONS ============
DROP POLICY IF EXISTS "Consultations gérables" ON public.consultations;
DROP POLICY IF EXISTS "Consultations lisibles" ON public.consultations;
CREATE POLICY "consultations_select" ON public.consultations FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','archiviste']::app_role[]));
CREATE POLICY "consultations_insert" ON public.consultations FOR INSERT TO authenticated
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien']::app_role[]));
CREATE POLICY "consultations_update" ON public.consultations FOR UPDATE TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien']::app_role[]));
CREATE POLICY "consultations_delete" ON public.consultations FOR DELETE TO authenticated
  USING (public.is_admin(auth.uid()));

-- ============ CONSULTATION_DIAGNOSTICS ============
DROP POLICY IF EXISTS "Diag assoc gérables" ON public.consultation_diagnostics;
DROP POLICY IF EXISTS "Diag assoc lisibles" ON public.consultation_diagnostics;
CREATE POLICY "cdiag_select" ON public.consultation_diagnostics FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','archiviste']::app_role[]));
CREATE POLICY "cdiag_write" ON public.consultation_diagnostics FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien']::app_role[]));

-- ============ HOSPITALISATIONS ============
DROP POLICY IF EXISTS "Hospi gérables" ON public.hospitalisations;
DROP POLICY IF EXISTS "Hospi lisibles" ON public.hospitalisations;
CREATE POLICY "hospi_select" ON public.hospitalisations FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier','secretaire','archiviste']::app_role[]));
CREATE POLICY "hospi_insert" ON public.hospitalisations FOR INSERT TO authenticated
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','infirmier','secretaire']::app_role[]));
CREATE POLICY "hospi_update" ON public.hospitalisations FOR UPDATE TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','infirmier','secretaire']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','infirmier','secretaire']::app_role[]));
CREATE POLICY "hospi_delete" ON public.hospitalisations FOR DELETE TO authenticated
  USING (public.is_admin(auth.uid()));

-- ============ HOSPITAL_SURVEILLANCE ============
DROP POLICY IF EXISTS "Surveillance gérables" ON public.hospital_surveillance;
DROP POLICY IF EXISTS "Surveillance lisibles" ON public.hospital_surveillance;
CREATE POLICY "surv_select" ON public.hospital_surveillance FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier','archiviste']::app_role[]));
CREATE POLICY "surv_write" ON public.hospital_surveillance FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier']::app_role[]));

-- ============ EXAMENS ============
DROP POLICY IF EXISTS "Examens gérables" ON public.examens;
DROP POLICY IF EXISTS "Examens lisibles" ON public.examens;
CREATE POLICY "examens_select" ON public.examens FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','infirmier','technicien_radiologie','archiviste']::app_role[]));
CREATE POLICY "examens_write" ON public.examens FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','technicien_radiologie']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','technicien_radiologie']::app_role[]));

-- ============ EXAM_FILES ============
DROP POLICY IF EXISTS "Authenticated delete exam_files" ON public.exam_files;
DROP POLICY IF EXISTS "Authenticated read exam_files" ON public.exam_files;
DROP POLICY IF EXISTS "Authenticated update exam_files" ON public.exam_files;
DROP POLICY IF EXISTS "Authenticated write exam_files" ON public.exam_files;
CREATE POLICY "exam_files_select" ON public.exam_files FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','infirmier','technicien_radiologie','archiviste']::app_role[]));
CREATE POLICY "exam_files_insert" ON public.exam_files FOR INSERT TO authenticated
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','technicien_radiologie']::app_role[]));
CREATE POLICY "exam_files_update" ON public.exam_files FOR UPDATE TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','technicien_radiologie']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','technicien_radiologie']::app_role[]));
CREATE POLICY "exam_files_delete" ON public.exam_files FOR DELETE TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','technicien_radiologie']::app_role[]));

-- ============ INTERVENTIONS ============
DROP POLICY IF EXISTS "Interv gérables" ON public.interventions;
DROP POLICY IF EXISTS "Interv lisibles" ON public.interventions;
CREATE POLICY "interv_select" ON public.interventions FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','archiviste']::app_role[]));
CREATE POLICY "interv_write" ON public.interventions FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste']::app_role[]));

-- ============ INTERVENTION_FILES ============
DROP POLICY IF EXISTS "Fichiers interv gérables" ON public.intervention_files;
DROP POLICY IF EXISTS "Fichiers interv lisibles" ON public.intervention_files;
CREATE POLICY "interv_files_select" ON public.intervention_files FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','archiviste']::app_role[]));
CREATE POLICY "interv_files_write" ON public.intervention_files FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste']::app_role[]));

-- ============ OPERATIVE_REPORTS ============
DROP POLICY IF EXISTS "CRO gérables" ON public.operative_reports;
DROP POLICY IF EXISTS "CRO lisibles" ON public.operative_reports;
CREATE POLICY "cro_select" ON public.operative_reports FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','archiviste']::app_role[]));
CREATE POLICY "cro_write" ON public.operative_reports FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste']::app_role[]));

-- ============ PRESCRIPTIONS ============
DROP POLICY IF EXISTS "auth delete prescriptions" ON public.prescriptions;
DROP POLICY IF EXISTS "auth insert prescriptions" ON public.prescriptions;
DROP POLICY IF EXISTS "auth read prescriptions" ON public.prescriptions;
DROP POLICY IF EXISTS "auth update prescriptions" ON public.prescriptions;
CREATE POLICY "presc_select" ON public.prescriptions FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','infirmier','archiviste']::app_role[]));
CREATE POLICY "presc_insert" ON public.prescriptions FOR INSERT TO authenticated
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien']::app_role[]) AND auth.uid() = created_by);
CREATE POLICY "presc_update" ON public.prescriptions FOR UPDATE TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien']::app_role[]));
CREATE POLICY "presc_delete" ON public.prescriptions FOR DELETE TO authenticated
  USING (public.is_admin(auth.uid()));

-- ============ SPECIALTY_PRESCRIPTIONS ============
DROP POLICY IF EXISTS "Authenticated read specialty prescriptions" ON public.specialty_prescriptions;
DROP POLICY IF EXISTS "Authenticated write specialty prescriptions" ON public.specialty_prescriptions;
CREATE POLICY "spresc_select" ON public.specialty_prescriptions FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier','archiviste']::app_role[]));
CREATE POLICY "spresc_write" ON public.specialty_prescriptions FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste']::app_role[]));

-- ============ PROGRAMMATION_INTERVENTIONS ============
DROP POLICY IF EXISTS "prog_delete_auth" ON public.programmation_interventions;
DROP POLICY IF EXISTS "prog_insert_auth" ON public.programmation_interventions;
DROP POLICY IF EXISTS "prog_select_auth" ON public.programmation_interventions;
DROP POLICY IF EXISTS "prog_update_auth" ON public.programmation_interventions;
CREATE POLICY "prog_select" ON public.programmation_interventions FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier','archiviste']::app_role[]));
CREATE POLICY "prog_write" ON public.programmation_interventions FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste']::app_role[]));

-- ============ BEDS ============
DROP POLICY IF EXISTS "beds_authenticated_all" ON public.beds;
CREATE POLICY "beds_select" ON public.beds FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier','secretaire','archiviste']::app_role[]));
CREATE POLICY "beds_write" ON public.beds FOR ALL TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['administrateur','infirmier']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','infirmier']::app_role[]));

-- ============ RENDEZ_VOUS ============
DROP POLICY IF EXISTS "rdv_delete_owner_or_admin" ON public.rendez_vous;
DROP POLICY IF EXISTS "rdv_insert_auth" ON public.rendez_vous;
DROP POLICY IF EXISTS "rdv_select_auth" ON public.rendez_vous;
DROP POLICY IF EXISTS "rdv_update_auth" ON public.rendez_vous;
CREATE POLICY "rdv_select" ON public.rendez_vous FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','secretaire']::app_role[]));
CREATE POLICY "rdv_insert" ON public.rendez_vous FOR INSERT TO authenticated
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','secretaire']::app_role[]));
CREATE POLICY "rdv_update" ON public.rendez_vous FOR UPDATE TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','secretaire']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','secretaire']::app_role[]));
CREATE POLICY "rdv_delete" ON public.rendez_vous FOR DELETE TO authenticated
  USING (public.is_admin(auth.uid()));

-- ============ PATIENTS ============
DROP POLICY IF EXISTS "Patients modifiables par connectés" ON public.patients;
CREATE POLICY "patients_update" ON public.patients FOR UPDATE TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','secretaire']::app_role[]))
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','secretaire']::app_role[]));
