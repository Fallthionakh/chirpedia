DROP POLICY IF EXISTS consultations_select ON public.consultations;
CREATE POLICY consultations_select ON public.consultations FOR SELECT TO authenticated
USING (has_any_role(auth.uid(), ARRAY['administrateur'::app_role,'chirurgien'::app_role,'archiviste'::app_role,'ssi'::app_role,'infirmier'::app_role]));

DROP POLICY IF EXISTS interv_select ON public.interventions;
CREATE POLICY interv_select ON public.interventions FOR SELECT TO authenticated
USING (has_any_role(auth.uid(), ARRAY['administrateur'::app_role,'chirurgien'::app_role,'medecin_anesthesiste'::app_role,'archiviste'::app_role,'ssi'::app_role,'infirmier'::app_role]));