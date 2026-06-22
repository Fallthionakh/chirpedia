
ALTER TABLE public.consultations
  ADD COLUMN IF NOT EXISTS modifie_le timestamptz,
  ADD COLUMN IF NOT EXISTS modifie_par uuid;

CREATE OR REPLACE FUNCTION public.set_consultation_modifie()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.modifie_le := now();
  NEW.modifie_par := auth.uid();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_consultations_modifie ON public.consultations;
CREATE TRIGGER trg_consultations_modifie
  BEFORE UPDATE ON public.consultations
  FOR EACH ROW EXECUTE FUNCTION public.set_consultation_modifie();

-- Pathologies: autoriser l'INSERT pour les rôles cliniques
DROP POLICY IF EXISTS "pathologies_insert_clinical" ON public.pathologies;
CREATE POLICY "pathologies_insert_clinical" ON public.pathologies
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_role(auth.uid(), 'administrateur')
    OR public.has_role(auth.uid(), 'chirurgien')
    OR public.has_role(auth.uid(), 'medecin_anesthesiste')
    OR public.has_role(auth.uid(), 'infirmier')
  );
