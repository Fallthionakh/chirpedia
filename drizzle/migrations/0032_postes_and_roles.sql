CREATE TABLE public.postes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (char_length(code) BETWEEN 1 AND 80),
  libelle text NOT NULL CHECK (char_length(libelle) BETWEEN 1 AND 120),
  description text,
  roles public.app_role[] NOT NULL DEFAULT '{}',
  permissions jsonb NOT NULL DEFAULT '{}'::jsonb,
  gere_fiches_rh boolean NOT NULL DEFAULT false,
  gere_calendrier boolean NOT NULL DEFAULT false,
  gere_mots_de_passe boolean NOT NULL DEFAULT false,
  actif boolean NOT NULL DEFAULT true,
  ordre integer NOT NULL DEFAULT 100,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.user_postes (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  poste_id uuid NOT NULL REFERENCES public.postes(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, poste_id)
);
CREATE INDEX user_postes_poste_idx ON public.user_postes (poste_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.postes TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.user_postes TO authenticated;
GRANT ALL ON public.postes, public.user_postes TO service_role;

INSERT INTO public.postes (code, libelle, gere_fiches_rh, gere_calendrier, gere_mots_de_passe, ordre) VALUES
 ('chef_de_service','Chef de service',true,false,true,1),
 ('surveillant_de_service','Surveillant de service',false,true,false,2),
 ('major_de_service','Major de service',false,true,false,3),
 ('chef_de_division','Chef de division',false,false,false,4),
 ('chef_d_unite','Chef d''unité',false,false,false,5),
 ('chef_d_equipe','Chef d''équipe',false,false,false,6),
 ('agent_de_service','Agent de service',false,false,false,7);
UPDATE public.postes p SET permissions = t.permissions FROM public.permission_templates t WHERE t.kind='poste' AND t.template_key=p.code;
INSERT INTO public.user_postes (user_id, poste_id) SELECT pr.id, po.id FROM public.profiles pr JOIN public.postes po ON po.code = pr.poste ON CONFLICT DO NOTHING;
COMMENT ON COLUMN public.profiles.poste IS 'DEPRECATED: replaced by user_postes';

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role=_role)
      OR EXISTS (SELECT 1 FROM public.user_postes up JOIN public.postes p ON p.id=up.poste_id WHERE up.user_id=_user_id AND p.actif AND _role = ANY(p.roles))
$$;
CREATE OR REPLACE FUNCTION public.has_any_role(_user_id uuid, _roles app_role[]) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role = ANY(_roles))
      OR EXISTS (SELECT 1 FROM public.user_postes up JOIN public.postes p ON p.id=up.poste_id WHERE up.user_id=_user_id AND p.actif AND p.roles && _roles)
$$;
CREATE OR REPLACE FUNCTION public.is_admin(_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT public.has_role(_user_id, 'administrateur')
$$;
CREATE OR REPLACE FUNCTION public.user_poste_flag(_user_id uuid, _flag text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_postes up JOIN public.postes p ON p.id=up.poste_id WHERE up.user_id=_user_id AND p.actif AND
    CASE _flag WHEN 'fiches' THEN p.gere_fiches_rh WHEN 'calendrier' THEN p.gere_calendrier WHEN 'mots_de_passe' THEN p.gere_mots_de_passe ELSE false END)
$$;
CREATE OR REPLACE FUNCTION public.my_effective_roles() RETURNS SETOF app_role LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT role FROM public.user_roles WHERE user_id=auth.uid()
  UNION SELECT unnest(p.roles) FROM public.user_postes up JOIN public.postes p ON p.id=up.poste_id WHERE up.user_id=auth.uid() AND p.actif
$$;
REVOKE ALL ON FUNCTION public.user_poste_flag(uuid,text), public.my_effective_roles() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.user_poste_flag(uuid,text), public.my_effective_roles() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.rh_manage_agents() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT public.rh_is_staff() AND public.user_poste_flag(auth.uid(),'fiches'); $$;
CREATE OR REPLACE FUNCTION public.rh_manage_calendar() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT public.rh_is_staff() AND public.user_poste_flag(auth.uid(),'calendrier'); $$;
CREATE OR REPLACE FUNCTION public.can_manage_password_resets(_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(_user_id,'administrateur') OR public.user_poste_flag(_user_id,'mots_de_passe')
$$;

ALTER TABLE public.postes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_postes ENABLE ROW LEVEL SECURITY;
CREATE POLICY postes_read ON public.postes FOR SELECT TO authenticated USING ((SELECT public.rh_is_staff()));
CREATE POLICY postes_insert ON public.postes FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_admin((SELECT auth.uid()))));
CREATE POLICY postes_update ON public.postes FOR UPDATE TO authenticated USING ((SELECT public.is_admin((SELECT auth.uid())))) WITH CHECK ((SELECT public.is_admin((SELECT auth.uid()))));
CREATE POLICY postes_delete ON public.postes FOR DELETE TO authenticated USING ((SELECT public.is_admin((SELECT auth.uid()))));
CREATE POLICY user_postes_read ON public.user_postes FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()) OR (SELECT public.is_admin((SELECT auth.uid()))) OR (SELECT public.rh_is_staff()));
CREATE POLICY user_postes_insert ON public.user_postes FOR INSERT TO authenticated WITH CHECK ((SELECT public.is_admin((SELECT auth.uid()))));
CREATE POLICY user_postes_delete ON public.user_postes FOR DELETE TO authenticated USING ((SELECT public.is_admin((SELECT auth.uid()))));
CREATE TRIGGER postes_updated_at BEFORE UPDATE ON public.postes FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();