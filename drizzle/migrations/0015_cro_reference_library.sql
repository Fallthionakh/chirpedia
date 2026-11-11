CREATE TABLE public.cro_references (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), source_key text UNIQUE NOT NULL,
 category text NOT NULL DEFAULT '', diagnostic text NOT NULL DEFAULT '', indication text NOT NULL DEFAULT '',
 exploration text NOT NULL DEFAULT '', gestes text NOT NULL DEFAULT '', abord text NOT NULL DEFAULT '', extraction_quality text NOT NULL DEFAULT '',
 status text NOT NULL DEFAULT 'a_verifier' CHECK (status IN ('a_verifier','valide','retire')),
 version integer NOT NULL DEFAULT 1, validated_by uuid, validated_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.cro_references TO authenticated;
GRANT ALL ON public.cro_references TO service_role;
ALTER TABLE public.cro_references ENABLE ROW LEVEL SECURITY;
CREATE POLICY cro_refs_read ON public.cro_references FOR SELECT TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien']::public.app_role[]) OR (status='valide' AND public.has_role(auth.uid(),'medecin_anesthesiste')));
CREATE POLICY cro_refs_insert ON public.cro_references FOR INSERT TO authenticated WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien']::public.app_role[]));
CREATE POLICY cro_refs_update ON public.cro_references FOR UPDATE TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien']::public.app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien']::public.app_role[]));
CREATE TABLE public.cro_reference_sources (
 reference_id uuid PRIMARY KEY REFERENCES public.cro_references(id), origin text NOT NULL, original_data jsonb NOT NULL, imported_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.cro_reference_sources TO authenticated;
GRANT ALL ON public.cro_reference_sources TO service_role;
ALTER TABLE public.cro_reference_sources ENABLE ROW LEVEL SECURITY;
CREATE POLICY cro_sources_read ON public.cro_reference_sources FOR SELECT TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien']::public.app_role[]));
CREATE TABLE public.cro_reference_versions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reference_id uuid NOT NULL REFERENCES public.cro_references(id), version integer NOT NULL, snapshot jsonb NOT NULL, actor_id uuid, changed_at timestamptz NOT NULL DEFAULT now(), UNIQUE(reference_id,version)
);
GRANT SELECT ON public.cro_reference_versions TO authenticated;
GRANT ALL ON public.cro_reference_versions TO service_role;
ALTER TABLE public.cro_reference_versions ENABLE ROW LEVEL SECURITY;
CREATE POLICY cro_versions_read ON public.cro_reference_versions FOR SELECT TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien']::public.app_role[]));
CREATE TABLE public.cro_reference_aliases (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), kind text NOT NULL CHECK(kind IN ('category','diagnostic','indication')), alias text NOT NULL, canonical text NOT NULL, updated_by uuid, updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(kind,alias)
);
GRANT SELECT, INSERT, UPDATE ON public.cro_reference_aliases TO authenticated;
GRANT ALL ON public.cro_reference_aliases TO service_role;
ALTER TABLE public.cro_reference_aliases ENABLE ROW LEVEL SECURITY;
CREATE POLICY cro_alias_read ON public.cro_reference_aliases FOR SELECT TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste']::public.app_role[]));
CREATE POLICY cro_alias_write ON public.cro_reference_aliases FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien']::public.app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien']::public.app_role[]));
CREATE TABLE public.cro_alias_versions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), alias_id uuid NOT NULL REFERENCES public.cro_reference_aliases(id), snapshot jsonb NOT NULL, actor_id uuid, changed_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.cro_alias_versions TO authenticated;
GRANT ALL ON public.cro_alias_versions TO service_role;
ALTER TABLE public.cro_alias_versions ENABLE ROW LEVEL SECURITY;
CREATE POLICY cro_alias_history_read ON public.cro_alias_versions FOR SELECT TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien']::public.app_role[]));
CREATE FUNCTION public.cro_reference_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF TG_OP='INSERT' THEN
  NEW.version:=1; NEW.status:='a_verifier'; NEW.validated_by:=NULL; NEW.validated_at:=NULL;
 ELSE
  IF NEW.source_key IS DISTINCT FROM OLD.source_key THEN RAISE EXCEPTION 'Origine immuable'; END IF;
  NEW.version:=OLD.version+1;
  IF ROW(NEW.category,NEW.diagnostic,NEW.indication,NEW.exploration,NEW.gestes,NEW.abord) IS DISTINCT FROM ROW(OLD.category,OLD.diagnostic,OLD.indication,OLD.exploration,OLD.gestes,OLD.abord) THEN NEW.status:='a_verifier'; END IF;
  IF NEW.status='valide' THEN
   IF NOT public.has_any_role(auth.uid(),ARRAY['administrateur','chirurgien']::public.app_role[]) THEN RAISE EXCEPTION 'Validation réservée aux chirurgiens et administrateurs'; END IF;
   IF btrim(NEW.category)='' OR btrim(NEW.diagnostic)='' OR btrim(NEW.indication)='' OR (btrim(NEW.exploration)='' AND btrim(NEW.gestes)='') THEN RAISE EXCEPTION 'Complétez catégorie, diagnostic, indication et au moins une proposition'; END IF;
   NEW.validated_by:=auth.uid(); NEW.validated_at:=now();
  ELSE NEW.validated_by:=NULL; NEW.validated_at:=NULL; END IF;
 END IF;
 NEW.updated_at:=now(); RETURN NEW;
END $$;
CREATE TRIGGER cro_reference_guard BEFORE INSERT OR UPDATE ON public.cro_references FOR EACH ROW EXECUTE FUNCTION public.cro_reference_guard();
CREATE FUNCTION public.cro_reference_history() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 INSERT INTO public.cro_reference_versions(reference_id,version,snapshot,actor_id) VALUES(NEW.id,NEW.version,to_jsonb(NEW),auth.uid()); RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.cro_reference_history() FROM PUBLIC;
CREATE TRIGGER cro_reference_history AFTER INSERT OR UPDATE ON public.cro_references FOR EACH ROW EXECUTE FUNCTION public.cro_reference_history();
CREATE FUNCTION public.cro_alias_history() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 NEW.updated_by:=auth.uid(); NEW.updated_at:=now();
 INSERT INTO public.cro_alias_versions(alias_id,snapshot,actor_id) VALUES(NEW.id,to_jsonb(NEW),auth.uid()); RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.cro_alias_history() FROM PUBLIC;
CREATE TRIGGER cro_alias_history AFTER INSERT OR UPDATE ON public.cro_reference_aliases FOR EACH ROW EXECUTE FUNCTION public.cro_alias_history();
CREATE INDEX cro_refs_status ON public.cro_references(status,updated_at DESC);
