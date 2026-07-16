
-- vpa_requests : nouveaux champs pour Plan anesthésique + antibiothérapie + chimiothérapie
ALTER TABLE public.vpa_requests
  ADD COLUMN IF NOT EXISTS plan_types text[] DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS plan_generale_details text[] DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS plan_locoregionale_details text[] DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS technique_ventilation text,
  ADD COLUMN IF NOT EXISTS monitoring_prevu text,
  ADD COLUMN IF NOT EXISTS premedication text,
  ADD COLUMN IF NOT EXISTS antibioprophylaxie text,
  ADD COLUMN IF NOT EXISTS antibiotherapie text,
  ADD COLUMN IF NOT EXISTS besoin_produits_sanguins boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS reanimation_postop boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS admission_soins_intensifs boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS atcd_chimiotherapie text;

-- Tables de référence extensibles
CREATE TABLE IF NOT EXISTS public.vpa_plan_generale_options (
  value text PRIMARY KEY,
  label text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.vpa_plan_generale_options TO authenticated;
GRANT ALL ON public.vpa_plan_generale_options TO service_role;
ALTER TABLE public.vpa_plan_generale_options ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "read plan generale" ON public.vpa_plan_generale_options;
CREATE POLICY "read plan generale" ON public.vpa_plan_generale_options FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "insert plan generale" ON public.vpa_plan_generale_options;
CREATE POLICY "insert plan generale" ON public.vpa_plan_generale_options FOR INSERT TO authenticated WITH CHECK (true);

INSERT INTO public.vpa_plan_generale_options(value,label) VALUES
  ('AG+IOT','AG+IOT'),('AG+ML','AG+ML'),('AG+MS','AG+MS')
ON CONFLICT (value) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.vpa_plan_locoregionale_options (
  value text PRIMARY KEY,
  label text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.vpa_plan_locoregionale_options TO authenticated;
GRANT ALL ON public.vpa_plan_locoregionale_options TO service_role;
ALTER TABLE public.vpa_plan_locoregionale_options ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "read plan lr" ON public.vpa_plan_locoregionale_options;
CREATE POLICY "read plan lr" ON public.vpa_plan_locoregionale_options FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "insert plan lr" ON public.vpa_plan_locoregionale_options;
CREATE POLICY "insert plan lr" ON public.vpa_plan_locoregionale_options FOR INSERT TO authenticated WITH CHECK (true);

INSERT INTO public.vpa_plan_locoregionale_options(value,label) VALUES
  ('RA','RA'),
  ('bloc_membre_superieur','Bloc membre supérieur'),
  ('bloc_membre_inferieur','Bloc membre inférieur'),
  ('blocs_parietaux','Blocs pariétaux')
ON CONFLICT (value) DO NOTHING;
