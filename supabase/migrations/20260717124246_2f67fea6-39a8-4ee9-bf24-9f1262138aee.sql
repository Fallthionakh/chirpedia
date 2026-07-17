
-- Types de documents
CREATE TABLE public.patient_document_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  libelle text NOT NULL UNIQUE,
  categorie text NOT NULL CHECK (categorie IN ('imagerie','laboratoire','document','image')),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.patient_document_types TO authenticated;
GRANT ALL ON public.patient_document_types TO service_role;
ALTER TABLE public.patient_document_types ENABLE ROW LEVEL SECURITY;
CREATE POLICY "types_select_auth" ON public.patient_document_types FOR SELECT TO authenticated USING (true);
CREATE POLICY "types_insert_auth" ON public.patient_document_types FOR INSERT TO authenticated WITH CHECK (true);

INSERT INTO public.patient_document_types (libelle, categorie) VALUES
  ('Laboratoire','laboratoire'),
  ('Imagerie','imagerie'),
  ('ECG','imagerie'),
  ('EEG','imagerie'),
  ('EMG','imagerie'),
  ('Échographie','imagerie'),
  ('Radiographie','imagerie'),
  ('Document simple','document'),
  ('Image','image'),
  ('Autres','document');

-- Documents patient
CREATE TABLE public.patient_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  type text NOT NULL,
  categorie text NOT NULL CHECK (categorie IN ('imagerie','laboratoire','document','image')),
  titre text,
  description text,
  storage_path text NOT NULL,
  mime_type text,
  taille bigint,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  deleted_by uuid,
  deletion_reason text
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.patient_documents TO authenticated;
GRANT ALL ON public.patient_documents TO service_role;
ALTER TABLE public.patient_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pdoc_select_auth" ON public.patient_documents FOR SELECT TO authenticated USING (true);
CREATE POLICY "pdoc_insert_auth" ON public.patient_documents FOR INSERT TO authenticated WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY "pdoc_update_auth" ON public.patient_documents FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "pdoc_delete_auth" ON public.patient_documents FOR DELETE TO authenticated USING (true);

CREATE INDEX ON public.patient_documents(patient_id) WHERE deleted_at IS NULL;

-- Audit soft delete
CREATE TRIGGER trg_patient_documents_soft_delete
AFTER UPDATE ON public.patient_documents
FOR EACH ROW EXECUTE FUNCTION public.log_soft_delete();

-- Storage policies pour bucket patient-documents
CREATE POLICY "pdoc_storage_select" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'patient-documents');
CREATE POLICY "pdoc_storage_insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'patient-documents');
CREATE POLICY "pdoc_storage_update" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'patient-documents');
CREATE POLICY "pdoc_storage_delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'patient-documents');
