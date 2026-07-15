
DROP POLICY IF EXISTS "auth insert types_interventions" ON public.types_interventions;
CREATE POLICY "ti_insert_clinical" ON public.types_interventions
  FOR INSERT TO authenticated
  WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste']::app_role[]));

CREATE OR REPLACE FUNCTION public.user_has_care_relation(_user uuid, _patient uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.consultations WHERE patient_id = _patient AND created_by = _user)
      OR EXISTS (SELECT 1 FROM public.hospitalisations WHERE patient_id = _patient AND created_by = _user)
      OR EXISTS (SELECT 1 FROM public.interventions WHERE patient_id = _patient AND created_by = _user)
      OR EXISTS (SELECT 1 FROM public.vpa_requests WHERE patient_id = _patient AND created_by = _user);
$$;

REVOKE ALL ON FUNCTION public.user_has_care_relation(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.user_has_care_relation(uuid, uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.user_has_care_relation(uuid, uuid) TO authenticated, service_role;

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
           AND (ef.uploaded_by = auth.uid() OR public.user_has_care_relation(auth.uid(), ef.patient_id))
      )
    )
  );
