CREATE TABLE public.rh_agents (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 prenom text NOT NULL, nom text NOT NULL, sexe text, fonction text NOT NULL DEFAULT '', poste text NOT NULL DEFAULT '',
 telephone text, actif boolean NOT NULL DEFAULT true,
 created_by uuid DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.rh_mouvements (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), agent_id uuid NOT NULL REFERENCES public.rh_agents(id) ON DELETE CASCADE,
 ancien_poste text, nouveau_poste text NOT NULL, date_effet date NOT NULL DEFAULT CURRENT_DATE, motif text,
 created_by uuid DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.rh_absences (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), agent_id uuid NOT NULL REFERENCES public.rh_agents(id) ON DELETE CASCADE,
 type text NOT NULL CHECK (type IN ('absence','permission','conge','retard')),
 date_debut date NOT NULL, date_fin date NOT NULL, duree_minutes integer, motif text,
 created_by uuid DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (date_fin >= date_debut));
CREATE TABLE public.rh_notations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), agent_id uuid NOT NULL REFERENCES public.rh_agents(id) ON DELETE CASCADE,
 periode text NOT NULL, note numeric NOT NULL CHECK (note >= 0 AND note <= 20), appreciation text,
 created_by uuid DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.rh_documents (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), agent_id uuid NOT NULL REFERENCES public.rh_agents(id) ON DELETE CASCADE,
 titre text NOT NULL, storage_path text NOT NULL, mime_type text,
 created_by uuid DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.rh_gardes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), agent_id uuid NOT NULL REFERENCES public.rh_agents(id) ON DELETE CASCADE,
 date_garde date NOT NULL, creneau text NOT NULL CHECK (creneau IN ('8H/16H','16H/8H')),
 created_by uuid DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (agent_id, date_garde, creneau));
CREATE INDEX ON public.rh_gardes(date_garde);
CREATE INDEX ON public.rh_absences(agent_id, date_debut);

DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['rh_agents','rh_mouvements','rh_absences','rh_notations','rh_documents','rh_gardes'] LOOP
  EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
  EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
  EXECUTE format($p$CREATE POLICY "RH gestionnaires" ON public.%I FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien']::public.app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien']::public.app_role[]))$p$, t);
 END LOOP; END $$;

CREATE TRIGGER rh_agents_updated BEFORE UPDATE ON public.rh_agents FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY "RH documents lecture" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'rh-documents' AND public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien']::public.app_role[]));
CREATE POLICY "RH documents ajout" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'rh-documents' AND public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien']::public.app_role[]));
CREATE POLICY "RH documents suppression" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'rh-documents' AND public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien']::public.app_role[]));