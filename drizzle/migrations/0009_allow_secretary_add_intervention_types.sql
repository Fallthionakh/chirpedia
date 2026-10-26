GRANT SELECT, INSERT ON public.types_interventions TO authenticated;
GRANT ALL ON public.types_interventions TO service_role;
CREATE POLICY ti_insert_secretary ON public.types_interventions
FOR INSERT TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'secretaire'::public.app_role));