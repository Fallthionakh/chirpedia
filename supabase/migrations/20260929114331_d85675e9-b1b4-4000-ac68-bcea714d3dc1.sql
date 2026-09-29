DROP POLICY IF EXISTS "rdv_select" ON public.rendez_vous;
DROP POLICY IF EXISTS "rdv_insert" ON public.rendez_vous;
DROP POLICY IF EXISTS "rdv_update" ON public.rendez_vous;

CREATE POLICY "rdv_select" ON public.rendez_vous
FOR SELECT TO authenticated
USING (has_any_role(auth.uid(), ARRAY['administrateur'::app_role,'chirurgien'::app_role,'secretaire'::app_role,'infirmier'::app_role,'medecin_anesthesiste'::app_role]));

CREATE POLICY "rdv_insert" ON public.rendez_vous
FOR INSERT TO authenticated
WITH CHECK (has_any_role(auth.uid(), ARRAY['administrateur'::app_role,'chirurgien'::app_role,'secretaire'::app_role,'infirmier'::app_role,'medecin_anesthesiste'::app_role]));

CREATE POLICY "rdv_update" ON public.rendez_vous
FOR UPDATE TO authenticated
USING (has_any_role(auth.uid(), ARRAY['administrateur'::app_role,'chirurgien'::app_role,'secretaire'::app_role,'infirmier'::app_role,'medecin_anesthesiste'::app_role]))
WITH CHECK (has_any_role(auth.uid(), ARRAY['administrateur'::app_role,'chirurgien'::app_role,'secretaire'::app_role,'infirmier'::app_role,'medecin_anesthesiste'::app_role]));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.rendez_vous TO authenticated;
GRANT ALL ON public.rendez_vous TO service_role;