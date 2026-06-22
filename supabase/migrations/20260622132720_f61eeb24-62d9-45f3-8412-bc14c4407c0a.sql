
-- Restrict types_interventions inserts to admins only
DROP POLICY IF EXISTS ti_insert_auth ON public.types_interventions;
CREATE POLICY ti_insert_admin ON public.types_interventions
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin(auth.uid()));

-- Restrict exam file storage reads to medical staff with a legitimate role,
-- the uploader, owner, or administrators.
DROP POLICY IF EXISTS "Examens storage read" ON storage.objects;
CREATE POLICY "Examens storage read" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'examens'
    AND (
      public.is_admin(auth.uid())
      OR owner = auth.uid()
      OR EXISTS (
        SELECT 1 FROM public.exam_files ef
        WHERE ef.file_path = storage.objects.name
          AND ef.deleted_at IS NULL
          AND (
            ef.uploaded_by = auth.uid()
            OR public.has_role(auth.uid(), 'chirurgien')
            OR public.has_role(auth.uid(), 'medecin_anesthesiste')
            OR public.has_role(auth.uid(), 'infirmier')
            OR public.has_role(auth.uid(), 'technicien_radiologie')
          )
      )
    )
  );
