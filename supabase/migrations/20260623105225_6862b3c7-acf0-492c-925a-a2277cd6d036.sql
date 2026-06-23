
-- Reference lists
CREATE TABLE public.formes_pharmaceutiques (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  libelle text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.formes_pharmaceutiques TO authenticated;
GRANT ALL ON public.formes_pharmaceutiques TO service_role;
ALTER TABLE public.formes_pharmaceutiques ENABLE ROW LEVEL SECURITY;
CREATE POLICY "fp_select" ON public.formes_pharmaceutiques FOR SELECT TO authenticated USING (true);
CREATE POLICY "fp_write" ON public.formes_pharmaceutiques FOR INSERT TO authenticated WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier']::app_role[]));

CREATE TABLE public.voies_administration (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  libelle text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.voies_administration TO authenticated;
GRANT ALL ON public.voies_administration TO service_role;
ALTER TABLE public.voies_administration ENABLE ROW LEVEL SECURITY;
CREATE POLICY "va_select" ON public.voies_administration FOR SELECT TO authenticated USING (true);
CREATE POLICY "va_write" ON public.voies_administration FOR INSERT TO authenticated WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier']::app_role[]));

CREATE TABLE public.actes_infirmiers (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  libelle text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.actes_infirmiers TO authenticated;
GRANT ALL ON public.actes_infirmiers TO service_role;
ALTER TABLE public.actes_infirmiers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ai_select" ON public.actes_infirmiers FOR SELECT TO authenticated USING (true);
CREATE POLICY "ai_write" ON public.actes_infirmiers FOR INSERT TO authenticated WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier']::app_role[]));

-- Seed
INSERT INTO public.formes_pharmaceutiques (libelle) VALUES
  ('Comprimé'),('Gélule'),('Sirop'),('Flacon'),('Bouteille'),('Suppositoire'),('Ampoule injectable'),('Sérum salé 0.9%'),('Sérum glucosé 5%'),('Sérum glucosé 10%'),('Pommade'),('Collyre'),('Spray'),('Patch')
ON CONFLICT DO NOTHING;
INSERT INTO public.voies_administration (libelle) VALUES
  ('Orale'),('Intraveineuse (IV)'),('Intramusculaire (IM)'),('Sous-cutanée (SC)'),('Rectale'),('Cutanée'),('Ophtalmique'),('Auriculaire'),('Nasale'),('Inhalation'),('Sublinguale')
ON CONFLICT DO NOTHING;
INSERT INTO public.actes_infirmiers (libelle) VALUES
  ('Pose de voie veineuse'),('Prélèvement sanguin'),('Contrôle des signes vitaux'),('Pansement'),('Sondage urinaire'),('Aspiration trachéale'),('Injection IM'),('Injection IV'),('Glycémie capillaire'),('Mobilisation / Kinésithérapie'),('Toilette du patient'),('Pose de sonde nasogastrique')
ON CONFLICT DO NOTHING;

-- Traitements
CREATE TABLE public.traitements (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  consultation_id uuid REFERENCES public.consultations(id) ON DELETE SET NULL,
  hospitalisation_id uuid REFERENCES public.hospitalisations(id) ON DELETE SET NULL,
  type text NOT NULL CHECK (type IN ('medicament','acte')),
  medicament text,
  forme_id uuid REFERENCES public.formes_pharmaceutiques(id),
  voie_id uuid REFERENCES public.voies_administration(id),
  posologie text,
  acte_id uuid REFERENCES public.actes_infirmiers(id),
  instructions text,
  debut_at timestamptz NOT NULL DEFAULT now(),
  frequence_heures integer,
  duree_jours integer,
  retard_valeur integer NOT NULL DEFAULT 30,
  retard_unite text NOT NULL DEFAULT 'minute' CHECK (retard_unite IN ('minute','heure','jour')),
  cree_par uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  deletion_reason text,
  deleted_by uuid REFERENCES auth.users(id)
);
CREATE INDEX idx_traitements_patient ON public.traitements(patient_id);
CREATE INDEX idx_traitements_hospi ON public.traitements(hospitalisation_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.traitements TO authenticated;
GRANT ALL ON public.traitements TO service_role;
ALTER TABLE public.traitements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "trt_select" ON public.traitements FOR SELECT TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier','archiviste']::app_role[]));
CREATE POLICY "trt_insert" ON public.traitements FOR INSERT TO authenticated WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste']::app_role[]));
CREATE POLICY "trt_update" ON public.traitements FOR UPDATE TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste']::app_role[]));
CREATE POLICY "trt_delete" ON public.traitements FOR DELETE TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien']::app_role[]));
CREATE TRIGGER trg_traitements_updated BEFORE UPDATE ON public.traitements FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Executions
CREATE TABLE public.traitement_executions (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  traitement_id uuid NOT NULL REFERENCES public.traitements(id) ON DELETE CASCADE,
  scheduled_at timestamptz NOT NULL,
  done_at timestamptz,
  done_by uuid REFERENCES auth.users(id),
  observation text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_trt_exec_traitement ON public.traitement_executions(traitement_id);
CREATE INDEX idx_trt_exec_scheduled ON public.traitement_executions(scheduled_at);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.traitement_executions TO authenticated;
GRANT ALL ON public.traitement_executions TO service_role;
ALTER TABLE public.traitement_executions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "trte_select" ON public.traitement_executions FOR SELECT TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier','archiviste']::app_role[]));
CREATE POLICY "trte_write" ON public.traitement_executions FOR ALL TO authenticated USING (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier']::app_role[])) WITH CHECK (public.has_any_role(auth.uid(), ARRAY['administrateur','chirurgien','medecin_anesthesiste','infirmier']::app_role[]));
CREATE TRIGGER trg_trte_updated BEFORE UPDATE ON public.traitement_executions FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
