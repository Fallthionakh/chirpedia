
REVOKE EXECUTE ON FUNCTION public.cascade_soft_delete() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.log_soft_delete() FROM PUBLIC, anon;

DROP POLICY IF EXISTS pdoc_select_auth ON public.patient_documents;
DROP POLICY IF EXISTS pdoc_insert_auth ON public.patient_documents;
DROP POLICY IF EXISTS pdoc_update_auth ON public.patient_documents;
DROP POLICY IF EXISTS pdoc_delete_auth ON public.patient_documents;

CREATE POLICY pdoc_select_scoped ON public.patient_documents
  FOR SELECT TO authenticated
  USING (
    public.is_admin(auth.uid())
    OR created_by = auth.uid()
    OR public.user_has_care_relation(auth.uid(), patient_id)
    OR public.has_any_role(auth.uid(), ARRAY['secretaire','chirurgien','medecin_anesthesiste','infirmier','archiviste','technicien_radiologie']::app_role[])
  );

CREATE POLICY pdoc_insert_scoped ON public.patient_documents
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND created_by = auth.uid()
    AND (
      public.is_admin(auth.uid())
      OR public.has_any_role(auth.uid(), ARRAY['secretaire','chirurgien','medecin_anesthesiste','infirmier','archiviste','technicien_radiologie']::app_role[])
    )
  );

CREATE POLICY pdoc_update_scoped ON public.patient_documents
  FOR UPDATE TO authenticated
  USING (public.is_admin(auth.uid()) OR created_by = auth.uid())
  WITH CHECK (public.is_admin(auth.uid()) OR created_by = auth.uid());

CREATE POLICY pdoc_delete_scoped ON public.patient_documents
  FOR DELETE TO authenticated
  USING (public.is_admin(auth.uid()) OR created_by = auth.uid());

DROP POLICY IF EXISTS pdoc_storage_select ON storage.objects;
DROP POLICY IF EXISTS pdoc_storage_insert ON storage.objects;
DROP POLICY IF EXISTS pdoc_storage_update ON storage.objects;
DROP POLICY IF EXISTS pdoc_storage_delete ON storage.objects;

CREATE POLICY pdoc_storage_select ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'patient-documents'
    AND (
      public.is_admin(auth.uid())
      OR owner = auth.uid()
      OR EXISTS (
        SELECT 1 FROM public.patient_documents pd
        WHERE pd.storage_path = storage.objects.name
          AND pd.deleted_at IS NULL
          AND (
            pd.created_by = auth.uid()
            OR public.user_has_care_relation(auth.uid(), pd.patient_id)
          )
      )
    )
  );

CREATE POLICY pdoc_storage_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'patient-documents'
    AND owner = auth.uid()
    AND (
      public.is_admin(auth.uid())
      OR public.has_any_role(auth.uid(), ARRAY['secretaire','chirurgien','medecin_anesthesiste','infirmier','archiviste','technicien_radiologie']::app_role[])
    )
  );

CREATE POLICY pdoc_storage_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'patient-documents' AND (public.is_admin(auth.uid()) OR owner = auth.uid()))
  WITH CHECK (bucket_id = 'patient-documents' AND (public.is_admin(auth.uid()) OR owner = auth.uid()));

CREATE POLICY pdoc_storage_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'patient-documents' AND (public.is_admin(auth.uid()) OR owner = auth.uid()));
