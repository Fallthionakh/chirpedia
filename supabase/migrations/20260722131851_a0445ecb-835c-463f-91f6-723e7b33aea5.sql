
DROP POLICY IF EXISTS "pathologies_insert_clinical" ON public.pathologies;
CREATE POLICY "pathologies_insert_clinical" ON public.pathologies FOR INSERT TO authenticated
WITH CHECK (has_any_role(auth.uid(), ARRAY['administrateur'::app_role, 'chirurgien'::app_role, 'medecin_anesthesiste'::app_role, 'infirmier'::app_role, 'secretaire'::app_role]));

DROP POLICY IF EXISTS "groupes_diagnostiques_insert_clinical" ON public.groupes_diagnostiques;
CREATE POLICY "groupes_diagnostiques_insert_clinical" ON public.groupes_diagnostiques FOR INSERT TO authenticated
WITH CHECK (has_any_role(auth.uid(), ARRAY['administrateur'::app_role, 'chirurgien'::app_role, 'medecin_anesthesiste'::app_role, 'infirmier'::app_role, 'secretaire'::app_role]));
