
-- Allow authenticated clinical users (non secretaire) to add reference values
CREATE POLICY "auth insert catalogue" ON public.catalogue_examens FOR INSERT TO authenticated
  WITH CHECK (NOT public.has_role(auth.uid(), 'secretaire'::app_role));

CREATE POLICY "auth insert types_interventions" ON public.types_interventions FOR INSERT TO authenticated
  WITH CHECK (NOT public.has_role(auth.uid(), 'secretaire'::app_role));

CREATE POLICY "auth insert groupes_diagnostiques" ON public.groupes_diagnostiques FOR INSERT TO authenticated
  WITH CHECK (NOT public.has_role(auth.uid(), 'secretaire'::app_role));
