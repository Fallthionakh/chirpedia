
-- ============ ROLES ============
CREATE TYPE public.app_role AS ENUM ('administrateur', 'chirurgien', 'infirmier', 'secretaire');
CREATE TYPE public.sexe_type AS ENUM ('M', 'F');
CREATE TYPE public.structure_reference AS ENUM ('poste_sante', 'centre_sante', 'hopital', 'lui_meme');
CREATE TYPE public.devenir_patient AS ENUM ('gueri', 'ameliore', 'stable', 'refere', 'transfere', 'decede', 'perdu_de_vue');
CREATE TYPE public.evolution_postop AS ENUM ('favorable', 'defavorable');

-- ============ PROFILES ============
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  prenom TEXT,
  nom TEXT,
  email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Profils lisibles par tous les connectés" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "Mise à jour de son propre profil" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id);

-- ============ USER ROLES ============
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

CREATE OR REPLACE FUNCTION public.is_admin(_user_id UUID)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = 'administrateur')
$$;

CREATE POLICY "Voir ses propres rôles" ON public.user_roles FOR SELECT TO authenticated USING (auth.uid() = user_id OR public.is_admin(auth.uid()));

-- ============ GROUPES DIAGNOSTIQUES ============
CREATE TABLE public.groupes_diagnostiques (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nom TEXT NOT NULL UNIQUE,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.groupes_diagnostiques TO authenticated;
GRANT ALL ON public.groupes_diagnostiques TO service_role;
ALTER TABLE public.groupes_diagnostiques ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Groupes lisibles par tous connectés" ON public.groupes_diagnostiques FOR SELECT TO authenticated USING (true);
CREATE POLICY "Groupes modifiables par connectés" ON public.groupes_diagnostiques FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- ============ PATHOLOGIES ============
CREATE TABLE public.pathologies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nom TEXT NOT NULL,
  groupe_id UUID REFERENCES public.groupes_diagnostiques(id) ON DELETE SET NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (nom, groupe_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pathologies TO authenticated;
GRANT ALL ON public.pathologies TO service_role;
ALTER TABLE public.pathologies ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Pathologies lisibles par connectés" ON public.pathologies FOR SELECT TO authenticated USING (true);
CREATE POLICY "Pathologies modifiables par connectés" ON public.pathologies FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- ============ PATIENTS ============
CREATE SEQUENCE public.numero_dossier_seq START 1;

CREATE TABLE public.patients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  numero_dossier TEXT NOT NULL UNIQUE DEFAULT ('CHP-' || LPAD(nextval('public.numero_dossier_seq')::TEXT, 6, '0')),
  ancien_numero_dossier TEXT,
  date_enregistrement DATE NOT NULL DEFAULT CURRENT_DATE,
  prenom TEXT NOT NULL,
  nom TEXT NOT NULL,
  sexe sexe_type NOT NULL,
  date_naissance DATE NOT NULL,
  adresse TEXT,
  telephone_parent TEXT,
  personne_a_contacter TEXT,
  telephone_urgence TEXT,
  couverture_medicale TEXT,
  structure_reference structure_reference,
  -- antécédents personnels
  atcd_medicaux TEXT,
  atcd_chirurgicaux TEXT,
  atcd_allergiques TEXT,
  atcd_medicamenteux TEXT,
  -- antécédents familiaux
  atcd_familiaux_malformations TEXT,
  atcd_familiaux_hereditaires TEXT,
  atcd_familiaux_autres TEXT,
  -- devenir
  devenir devenir_patient,
  devenir_date DATE,
  devenir_commentaire TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.patients TO authenticated;
GRANT ALL ON public.patients TO service_role;
ALTER TABLE public.patients ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Patients lisibles par connectés" ON public.patients FOR SELECT TO authenticated USING (true);
CREATE POLICY "Patients créés par connectés" ON public.patients FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Patients modifiables par connectés" ON public.patients FOR UPDATE TO authenticated USING (true);
CREATE POLICY "Patients supprimables par admin" ON public.patients FOR DELETE TO authenticated USING (public.is_admin(auth.uid()));

-- ============ CONSULTATIONS ============
CREATE TABLE public.consultations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  date_consultation DATE NOT NULL DEFAULT CURRENT_DATE,
  motif TEXT,
  plaintes TEXT,
  examen_clinique TEXT,
  diagnostic_principal TEXT,
  diagnostic_principal_pathologie_id UUID REFERENCES public.pathologies(id),
  groupe_diagnostique_id UUID REFERENCES public.groupes_diagnostiques(id),
  conduite_a_tenir TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.consultations TO authenticated;
GRANT ALL ON public.consultations TO service_role;
ALTER TABLE public.consultations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Consultations lisibles" ON public.consultations FOR SELECT TO authenticated USING (true);
CREATE POLICY "Consultations gérables" ON public.consultations FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- diagnostics associés
CREATE TABLE public.consultation_diagnostics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  consultation_id UUID NOT NULL REFERENCES public.consultations(id) ON DELETE CASCADE,
  pathologie_id UUID REFERENCES public.pathologies(id),
  diagnostic_libre TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.consultation_diagnostics TO authenticated;
GRANT ALL ON public.consultation_diagnostics TO service_role;
ALTER TABLE public.consultation_diagnostics ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Diag assoc lisibles" ON public.consultation_diagnostics FOR SELECT TO authenticated USING (true);
CREATE POLICY "Diag assoc gérables" ON public.consultation_diagnostics FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- ============ HOSPITALISATIONS ============
CREATE TABLE public.hospitalisations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  date_entree DATE NOT NULL,
  date_sortie DATE,
  motif TEXT,
  diagnostic_entree TEXT,
  diagnostic_sortie TEXT,
  service TEXT,
  lit TEXT,
  observations TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.hospitalisations TO authenticated;
GRANT ALL ON public.hospitalisations TO service_role;
ALTER TABLE public.hospitalisations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Hospi lisibles" ON public.hospitalisations FOR SELECT TO authenticated USING (true);
CREATE POLICY "Hospi gérables" ON public.hospitalisations FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- ============ INTERVENTIONS ============
CREATE TABLE public.interventions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  hospitalisation_id UUID REFERENCES public.hospitalisations(id) ON DELETE SET NULL,
  date_operatoire DATE NOT NULL,
  diagnostic_preop TEXT,
  diagnostic_postop TEXT,
  type_intervention TEXT,
  chirurgien TEXT,
  aide_operatoire TEXT,
  anesthesiste TEXT,
  type_anesthesie TEXT,
  compte_rendu TEXT,
  -- suites post-op
  evolution evolution_postop,
  complications TEXT,
  observation_postop TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.interventions TO authenticated;
GRANT ALL ON public.interventions TO service_role;
ALTER TABLE public.interventions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Interv lisibles" ON public.interventions FOR SELECT TO authenticated USING (true);
CREATE POLICY "Interv gérables" ON public.interventions FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- ============ AUDIT LOG ============
CREATE TABLE public.audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id),
  action TEXT NOT NULL,
  table_name TEXT NOT NULL,
  row_id UUID,
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.audit_log TO authenticated;
GRANT ALL ON public.audit_log TO service_role;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Audit lisible par admin" ON public.audit_log FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));
CREATE POLICY "Audit insertion par connectés" ON public.audit_log FOR INSERT TO authenticated WITH CHECK (true);

-- ============ TRIGGER updated_at ============
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;

CREATE TRIGGER trg_patients_updated BEFORE UPDATE ON public.patients FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_consultations_updated BEFORE UPDATE ON public.consultations FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_hospi_updated BEFORE UPDATE ON public.hospitalisations FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_interv_updated BEFORE UPDATE ON public.interventions FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_profiles_updated BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============ TRIGGER profil auto à l'inscription ============
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, email, prenom, nom)
  VALUES (NEW.id, NEW.email, NEW.raw_user_meta_data->>'prenom', NEW.raw_user_meta_data->>'nom');
  -- Premier utilisateur = administrateur, sinon secrétaire par défaut
  IF (SELECT COUNT(*) FROM public.user_roles) = 0 THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'administrateur');
  ELSE
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'secretaire');
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============ DONNÉES RÉFÉRENTIELLES ============
INSERT INTO public.groupes_diagnostiques (nom) VALUES
  ('Malformations congénitales'),
  ('Pathologies digestives'),
  ('Pathologies urologiques'),
  ('Pathologies néonatales'),
  ('Traumatismes'),
  ('Brûlures'),
  ('Tumeurs'),
  ('Infections chirurgicales'),
  ('Pathologies ORL chirurgicales'),
  ('Autres');

INSERT INTO public.pathologies (nom, groupe_id) 
SELECT p.nom, g.id FROM (VALUES
  ('Hernie ombilicale', 'Malformations congénitales'),
  ('Hernie inguinale', 'Malformations congénitales'),
  ('Hydrocèle', 'Malformations congénitales'),
  ('Cryptorchidie', 'Malformations congénitales'),
  ('Hypospadias', 'Malformations congénitales'),
  ('Fente labiale', 'Malformations congénitales'),
  ('Fente palatine', 'Malformations congénitales'),
  ('Atrésie de l''œsophage', 'Malformations congénitales'),
  ('Malformation anorectale', 'Malformations congénitales'),
  ('Omphalocèle', 'Malformations congénitales'),
  ('Gastroschisis', 'Malformations congénitales'),
  ('Invagination intestinale aiguë', 'Pathologies digestives'),
  ('Occlusion intestinale', 'Pathologies digestives'),
  ('Appendicite aiguë', 'Pathologies digestives'),
  ('Péritonite', 'Pathologies digestives'),
  ('Volvulus', 'Pathologies digestives'),
  ('Sténose hypertrophique du pylore', 'Pathologies digestives'),
  ('Reflux gastro-œsophagien compliqué', 'Pathologies digestives'),
  ('Phimosis', 'Pathologies urologiques'),
  ('Paraphimosis', 'Pathologies urologiques'),
  ('Torsion testiculaire', 'Pathologies urologiques'),
  ('Infection urinaire compliquée', 'Pathologies urologiques'),
  ('Reflux vésico-urétéral', 'Pathologies urologiques'),
  ('Fractures', 'Traumatismes'),
  ('Plaies', 'Traumatismes'),
  ('Traumatismes abdominaux', 'Traumatismes'),
  ('Traumatismes thoraciques', 'Traumatismes'),
  ('Traumatismes crâniens', 'Traumatismes'),
  ('Brûlure 1er degré', 'Brûlures'),
  ('Brûlure 2e degré', 'Brûlures'),
  ('Brûlure 3e degré', 'Brûlures'),
  ('Tumeur rénale', 'Tumeurs'),
  ('Tumeur abdominale', 'Tumeurs'),
  ('Tumeur des parties molles', 'Tumeurs')
) AS p(nom, groupe_nom)
JOIN public.groupes_diagnostiques g ON g.nom = p.groupe_nom;
