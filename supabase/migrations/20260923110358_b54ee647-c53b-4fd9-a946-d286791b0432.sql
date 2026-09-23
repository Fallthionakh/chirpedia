-- Libellés normalisés & synonymes pour la recherche et les statistiques
CREATE TABLE IF NOT EXISTS public.diagnostic_synonymes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  terme text NOT NULL,
  libelle_normalise text NOT NULL,
  groupe_id uuid REFERENCES public.groupes_diagnostiques(id) ON DELETE SET NULL,
  note text,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS diagnostic_synonymes_terme_key
  ON public.diagnostic_synonymes (lower(terme));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.diagnostic_synonymes TO authenticated;
GRANT ALL ON public.diagnostic_synonymes TO service_role;

ALTER TABLE public.diagnostic_synonymes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "synonymes lisibles par les utilisateurs" ON public.diagnostic_synonymes;
CREATE POLICY "synonymes lisibles par les utilisateurs"
  ON public.diagnostic_synonymes FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "synonymes gérés par les admins" ON public.diagnostic_synonymes;
CREATE POLICY "synonymes gérés par les admins"
  ON public.diagnostic_synonymes FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

DROP TRIGGER IF EXISTS set_diagnostic_synonymes_updated_at ON public.diagnostic_synonymes;
CREATE TRIGGER set_diagnostic_synonymes_updated_at
  BEFORE UPDATE ON public.diagnostic_synonymes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO public.diagnostic_synonymes (terme, libelle_normalise)
VALUES
  ('fx', 'FRACTURE'),
  ('fract', 'FRACTURE'),
  ('app', 'APPENDICITE'),
  ('appendicite aigue', 'APPENDICITE'),
  ('om', 'OSTEOMYELITE'),
  ('ic', 'INVAGINATION INTESTINALE AIGUE'),
  ('iia', 'INVAGINATION INTESTINALE AIGUE'),
  ('hie', 'HERNIE INGUINALE'),
  ('brulure', 'BRULURE'),
  ('tc', 'TRAUMATISME CRANIEN')
ON CONFLICT DO NOTHING;