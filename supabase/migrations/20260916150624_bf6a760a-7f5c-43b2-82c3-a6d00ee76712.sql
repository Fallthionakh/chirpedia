CREATE TABLE public.medicaments_catalogue (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nom text NOT NULL,
  dose_min numeric,
  dose_max numeric,
  prises_par_jour integer NOT NULL DEFAULT 1,
  created_by uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX medicaments_catalogue_nom_unique ON public.medicaments_catalogue (lower(nom));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.medicaments_catalogue TO authenticated;
GRANT ALL ON public.medicaments_catalogue TO service_role;

ALTER TABLE public.medicaments_catalogue ENABLE ROW LEVEL SECURITY;

CREATE POLICY "medicaments_catalogue_select" ON public.medicaments_catalogue
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "medicaments_catalogue_insert" ON public.medicaments_catalogue
  FOR INSERT TO authenticated WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "medicaments_catalogue_update_admin" ON public.medicaments_catalogue
  FOR UPDATE TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

CREATE POLICY "medicaments_catalogue_delete_admin" ON public.medicaments_catalogue
  FOR DELETE TO authenticated USING (public.is_admin(auth.uid()));

CREATE TRIGGER update_medicaments_catalogue_updated_at
  BEFORE UPDATE ON public.medicaments_catalogue
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
