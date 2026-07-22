
DROP POLICY IF EXISTS prog_select ON public.programmation_interventions;
DROP POLICY IF EXISTS prog_write ON public.programmation_interventions;

CREATE POLICY prog_select ON public.programmation_interventions
FOR SELECT TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier','archiviste','secretaire']::app_role[]));

CREATE POLICY prog_write ON public.programmation_interventions
FOR ALL TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','secretaire']::app_role[]))
WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','secretaire']::app_role[]));
