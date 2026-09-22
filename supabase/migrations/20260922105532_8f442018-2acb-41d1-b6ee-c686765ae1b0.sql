CREATE TABLE public.patient_consignes (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  hospitalisation_id uuid REFERENCES public.hospitalisations(id) ON DELETE CASCADE,
  service text,
  lit text,
  type text NOT NULL DEFAULT 'soin',
  priorite text NOT NULL DEFAULT 'normale',
  contenu text NOT NULL,
  echeance timestamptz,
  statut text NOT NULL DEFAULT 'a_faire',
  done_at timestamptz,
  done_by uuid REFERENCES auth.users(id),
  done_nom text,
  auteur_nom text,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  deleted_by uuid REFERENCES auth.users(id),
  deletion_reason text,
  CONSTRAINT patient_consignes_statut_chk CHECK (statut IN ('a_faire','faite','annulee')),
  CONSTRAINT patient_consignes_priorite_chk CHECK (priorite IN ('normale','importante','urgente'))
);

CREATE INDEX idx_patient_consignes_hosp ON public.patient_consignes (hospitalisation_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_patient_consignes_patient ON public.patient_consignes (patient_id) WHERE deleted_at IS NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.patient_consignes TO authenticated;
GRANT ALL ON public.patient_consignes TO service_role;

ALTER TABLE public.patient_consignes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "consignes_select" ON public.patient_consignes FOR SELECT TO authenticated USING (true);
CREATE POLICY "consignes_insert" ON public.patient_consignes FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "consignes_update" ON public.patient_consignes FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "consignes_delete" ON public.patient_consignes FOR DELETE TO authenticated USING (public.is_admin(auth.uid()));

CREATE TRIGGER update_patient_consignes_updated_at
BEFORE UPDATE ON public.patient_consignes
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();