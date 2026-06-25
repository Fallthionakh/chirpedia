
CREATE TABLE public.vpa_motif_categories (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  value text NOT NULL UNIQUE,
  label text NOT NULL,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.vpa_motif_categories TO authenticated;
GRANT ALL ON public.vpa_motif_categories TO service_role;

ALTER TABLE public.vpa_motif_categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can read vpa motif categories"
  ON public.vpa_motif_categories FOR SELECT TO authenticated USING (true);

CREATE POLICY "Authenticated can insert vpa motif categories"
  ON public.vpa_motif_categories FOR INSERT TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE TRIGGER update_vpa_motif_categories_updated_at
  BEFORE UPDATE ON public.vpa_motif_categories
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO public.vpa_motif_categories (value, label) VALUES
  ('aptitude', 'Aptitude à l''anesthésie'),
  ('aptitude_avec_reserve', 'Aptitude avec réserves'),
  ('inaptitude_temporaire', 'Inaptitude temporaire'),
  ('inaptitude_definitive', 'Inaptitude définitive')
ON CONFLICT (value) DO NOTHING;
