
-- 1. audit_log: restrict INSERT to own user_id
DROP POLICY IF EXISTS "Audit insertion par connectés" ON public.audit_log;
CREATE POLICY "Audit insertion par utilisateur"
  ON public.audit_log FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

-- 2. Reference data: read open, write admin-only
DROP POLICY IF EXISTS "auth write catalogue" ON public.catalogue_examens;
CREATE POLICY "Admin write catalogue" ON public.catalogue_examens
  FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "Groupes modifiables par connectés" ON public.groupes_diagnostiques;
CREATE POLICY "Groupes modifiables par admin" ON public.groupes_diagnostiques
  FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "Pathologies modifiables par connectés" ON public.pathologies;
CREATE POLICY "Pathologies modifiables par admin" ON public.pathologies
  FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

-- 3. profiles: own row or admin
DROP POLICY IF EXISTS "Profils lisibles par tous les connectés" ON public.profiles;
CREATE POLICY "Profil propre ou admin" ON public.profiles
  FOR SELECT TO authenticated
  USING (auth.uid() = id OR public.is_admin(auth.uid()));

-- 4. rendez_vous: delete only creator or admin
DROP POLICY IF EXISTS "rdv_delete_auth" ON public.rendez_vous;
CREATE POLICY "rdv_delete_owner_or_admin" ON public.rendez_vous
  FOR DELETE TO authenticated
  USING (created_by = auth.uid() OR public.is_admin(auth.uid()));

-- 5. Storage objects on 'examens' bucket: ownership checks
DROP POLICY IF EXISTS "Examens storage read" ON storage.objects;
DROP POLICY IF EXISTS "Examens storage insert" ON storage.objects;
DROP POLICY IF EXISTS "Examens storage update" ON storage.objects;
DROP POLICY IF EXISTS "Examens storage delete" ON storage.objects;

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
      )
    )
  );

CREATE POLICY "Examens storage insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'examens' AND owner = auth.uid());

CREATE POLICY "Examens storage update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'examens' AND (owner = auth.uid() OR public.is_admin(auth.uid())))
  WITH CHECK (bucket_id = 'examens' AND (owner = auth.uid() OR public.is_admin(auth.uid())));

CREATE POLICY "Examens storage delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'examens' AND (owner = auth.uid() OR public.is_admin(auth.uid())));
