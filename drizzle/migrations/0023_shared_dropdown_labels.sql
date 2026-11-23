CREATE TABLE public.dropdown_labels (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 scope text NOT NULL CHECK (scope IN ('structure_reference','prescription_presentation','infusion_solution','infusion_product','platre_upper','platre_lower','kine_type','dilatation_type','platre_intervention')),
 label text NOT NULL CHECK (char_length(btrim(label)) BETWEEN 1 AND 160 AND label = btrim(label)),
 normalized_label text NOT NULL CHECK (char_length(normalized_label) BETWEEN 1 AND 160),
 created_by uuid NOT NULL DEFAULT auth.uid(),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(scope, normalized_label)
);
GRANT SELECT, INSERT ON public.dropdown_labels TO authenticated;
GRANT ALL ON public.dropdown_labels TO service_role;
ALTER TABLE public.dropdown_labels ENABLE ROW LEVEL SECURITY;
CREATE POLICY dropdown_staff_read ON public.dropdown_labels FOR SELECT TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier','secretaire','archiviste','ssi','technicien_radiologie']::public.app_role[]));
CREATE POLICY dropdown_staff_add ON public.dropdown_labels FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid() AND public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier','secretaire','archiviste','ssi','technicien_radiologie']::public.app_role[]));