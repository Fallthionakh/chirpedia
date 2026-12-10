CREATE OR REPLACE FUNCTION public.can_manage_beds()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT public.has_any_role(auth.uid(), ARRAY['administrateur'::public.app_role, 'infirmier'::public.app_role])
      OR EXISTS (
        SELECT 1
          FROM public.user_postes up
          JOIN public.postes p ON p.id = up.poste_id
         WHERE up.user_id = auth.uid()
           AND p.actif
           AND p.permissions->>'lits' = 'write'
      )
$$;

REVOKE ALL ON FUNCTION public.can_manage_beds() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_beds() TO authenticated, service_role;

ALTER POLICY beds_write ON public.beds
  USING ((SELECT public.can_manage_beds()))
  WITH CHECK ((SELECT public.can_manage_beds()));