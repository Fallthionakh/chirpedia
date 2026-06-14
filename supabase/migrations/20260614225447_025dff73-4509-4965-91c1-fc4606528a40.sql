
-- 1) Extensions colonnes
ALTER TABLE public.programmation_interventions
  ADD COLUMN IF NOT EXISTS numero_vpa integer,
  ADD COLUMN IF NOT EXISTS date_vpa date,
  ADD COLUMN IF NOT EXISTS responsable_vpa text,
  ADD COLUMN IF NOT EXISTS note text;

ALTER TABLE public.consultations
  ADD COLUMN IF NOT EXISTS date_survenue date,
  ADD COLUMN IF NOT EXISTS date_premier_soin date;

-- 2) Catalogue d'examens
CREATE TABLE IF NOT EXISTS public.catalogue_examens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nom text NOT NULL,
  categorie text NOT NULL CHECK (categorie IN ('laboratoire','imagerie')),
  actif boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (nom, categorie)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.catalogue_examens TO authenticated;
GRANT ALL ON public.catalogue_examens TO service_role;
ALTER TABLE public.catalogue_examens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auth read catalogue" ON public.catalogue_examens FOR SELECT TO authenticated USING (true);
CREATE POLICY "auth write catalogue" ON public.catalogue_examens FOR ALL TO authenticated USING (true) WITH CHECK (true);

INSERT INTO public.catalogue_examens (nom, categorie) VALUES
  ('NFS','laboratoire'),('CRP','laboratoire'),('PCT','laboratoire'),
  ('Groupe sanguin / Rhésus','laboratoire'),('TP / TCK','laboratoire'),
  ('Calcémie','laboratoire'),('Bilirubine totale et conjuguée','laboratoire'),
  ('GGT','laboratoire'),('Alpha-foetoprotéine','laboratoire'),
  ('BHCG','laboratoire'),('CA 125','laboratoire'),
  ('Urée / Créatininémie','laboratoire'),('Ionogramme des protéines','laboratoire'),
  ('Ionogramme sanguin','laboratoire'),('Électrophorèse de l''hémoglobine','laboratoire'),
  ('Électrophorèse des protéines','laboratoire'),('Protéinurie de 24h','laboratoire'),
  ('Vitamine D','laboratoire'),('Calciurie','laboratoire'),
  ('ECBU et antibiogramme','laboratoire'),('IDR à la tuberculine','laboratoire'),
  ('Tubages gastriques','laboratoire'),('Caryotype','laboratoire'),
  ('Radiographie','imagerie'),('Échographie','imagerie'),
  ('Scanner (TDM)','imagerie'),('IRM','imagerie')
ON CONFLICT (nom, categorie) DO NOTHING;

-- 3) Prescriptions
CREATE TABLE IF NOT EXISTS public.prescriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  consultation_id uuid REFERENCES public.consultations(id) ON DELETE SET NULL,
  hospitalisation_id uuid REFERENCES public.hospitalisations(id) ON DELETE SET NULL,
  type text NOT NULL CHECK (type IN ('laboratoire','imagerie')),
  date_prescription date NOT NULL DEFAULT CURRENT_DATE,
  diagnostic_principal text,
  examens text[] NOT NULL DEFAULT '{}',
  notes text,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.prescriptions TO authenticated;
GRANT ALL ON public.prescriptions TO service_role;
ALTER TABLE public.prescriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auth read prescriptions" ON public.prescriptions FOR SELECT TO authenticated USING (true);
CREATE POLICY "auth insert prescriptions" ON public.prescriptions FOR INSERT TO authenticated WITH CHECK (auth.uid() = created_by);
CREATE POLICY "auth update prescriptions" ON public.prescriptions FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "auth delete prescriptions" ON public.prescriptions FOR DELETE TO authenticated USING (true);

CREATE TRIGGER update_prescriptions_updated_at BEFORE UPDATE ON public.prescriptions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
