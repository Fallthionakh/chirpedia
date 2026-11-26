CREATE TABLE public.permission_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('poste','fonction')),
  template_key text NOT NULL CHECK (char_length(template_key) BETWEEN 1 AND 120),
  permissions jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (kind, template_key)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.permission_templates TO authenticated;
GRANT ALL ON public.permission_templates TO service_role;
ALTER TABLE public.permission_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Modeles lecture gestionnaires" ON public.permission_templates FOR SELECT TO authenticated
  USING ((select public.has_any_role((select auth.uid()), ARRAY['administrateur','chirurgien']::app_role[])));
CREATE POLICY "Modeles creation admin" ON public.permission_templates FOR INSERT TO authenticated
  WITH CHECK ((select public.is_admin((select auth.uid()))));
CREATE POLICY "Modeles modification admin" ON public.permission_templates FOR UPDATE TO authenticated
  USING ((select public.is_admin((select auth.uid())))) WITH CHECK ((select public.is_admin((select auth.uid()))));
CREATE POLICY "Modeles suppression admin" ON public.permission_templates FOR DELETE TO authenticated
  USING ((select public.is_admin((select auth.uid()))));

ALTER TABLE public.rh_agents ADD COLUMN IF NOT EXISTS user_id uuid;
CREATE UNIQUE INDEX IF NOT EXISTS rh_agents_user_id_key ON public.rh_agents (user_id) WHERE user_id IS NOT NULL;