
CREATE INDEX IF NOT EXISTS idx_patients_created_at_desc ON public.patients (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_patients_nom_prenom ON public.patients (lower(nom), lower(prenom));
CREATE INDEX IF NOT EXISTS idx_patients_numero_dossier ON public.patients (numero_dossier);
CREATE INDEX IF NOT EXISTS idx_patients_ancien_numero ON public.patients (ancien_numero_dossier);
CREATE INDEX IF NOT EXISTS idx_patients_tel_parent ON public.patients (telephone_parent);
CREATE INDEX IF NOT EXISTS idx_patients_tel_urgence ON public.patients (telephone_urgence);
CREATE INDEX IF NOT EXISTS idx_patients_deleted_at ON public.patients (deleted_at) WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_consultations_patient_created ON public.consultations (patient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_consultations_created_desc ON public.consultations (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_consultations_statut ON public.consultations (statut);
CREATE INDEX IF NOT EXISTS idx_consultations_deleted_at ON public.consultations (deleted_at) WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_hospi_patient_created ON public.hospitalisations (patient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_hospi_created_desc ON public.hospitalisations (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_hospi_status ON public.hospitalisations (hospitalization_status);
CREATE INDEX IF NOT EXISTS idx_hospi_type_sejour ON public.hospitalisations (type_sejour);
CREATE INDEX IF NOT EXISTS idx_hospi_pending_admission ON public.hospitalisations (pending_admission) WHERE pending_admission = true;
CREATE INDEX IF NOT EXISTS idx_hospi_date_entree ON public.hospitalisations (date_entree DESC);
CREATE INDEX IF NOT EXISTS idx_hospi_deleted_at ON public.hospitalisations (deleted_at) WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_vpa_patient_created ON public.vpa_requests (patient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_vpa_created_desc ON public.vpa_requests (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_vpa_statut ON public.vpa_requests (statut);
CREATE INDEX IF NOT EXISTS idx_vpa_decision ON public.vpa_requests (decision);
CREATE INDEX IF NOT EXISTS idx_vpa_rdv_date ON public.vpa_requests (rdv_date);
CREATE INDEX IF NOT EXISTS idx_vpa_deleted_at ON public.vpa_requests (deleted_at) WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_interv_patient_created ON public.interventions (patient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_interv_created_desc ON public.interventions (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_interv_deleted_at ON public.interventions (deleted_at) WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_prog_date_prevue ON public.programmation_interventions (date_prevue);
CREATE INDEX IF NOT EXISTS idx_prog_patient ON public.programmation_interventions (patient_id);
CREATE INDEX IF NOT EXISTS idx_prog_statut ON public.programmation_interventions (statut);
CREATE INDEX IF NOT EXISTS idx_prog_deleted_at ON public.programmation_interventions (deleted_at) WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_rdv_date_heure ON public.rendez_vous (date_rdv, heure_rdv);
CREATE INDEX IF NOT EXISTS idx_rdv_patient ON public.rendez_vous (patient_id);
CREATE INDEX IF NOT EXISTS idx_rdv_statut ON public.rendez_vous (statut);
CREATE INDEX IF NOT EXISTS idx_rdv_deleted_at ON public.rendez_vous (deleted_at) WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_consult_diag_consult ON public.consultation_diagnostics (consultation_id);
CREATE INDEX IF NOT EXISTS idx_consult_diag_patho ON public.consultation_diagnostics (pathologie_id);

CREATE INDEX IF NOT EXISTS idx_patient_docs_patient ON public.patient_documents (patient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_exam_files_patient ON public.exam_files (patient_id, uploaded_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_created_desc ON public.audit_log (created_at DESC);

ANALYZE public.patients;
ANALYZE public.consultations;
ANALYZE public.hospitalisations;
ANALYZE public.vpa_requests;
ANALYZE public.interventions;
ANALYZE public.rendez_vous;
