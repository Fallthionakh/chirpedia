DROP POLICY IF EXISTS consultations_insert ON public.consultations;
DROP POLICY IF EXISTS consultations_update ON public.consultations;
DROP POLICY IF EXISTS consultations_select ON public.consultations;
CREATE POLICY consultations_select ON public.consultations FOR SELECT TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','archiviste','ssi','infirmier']::public.app_role[]));
CREATE POLICY consultations_insert ON public.consultations FOR INSERT TO authenticated
WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste']::public.app_role[]));
CREATE POLICY consultations_update ON public.consultations FOR UPDATE TO authenticated
USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste']::public.app_role[]))
WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste']::public.app_role[]));