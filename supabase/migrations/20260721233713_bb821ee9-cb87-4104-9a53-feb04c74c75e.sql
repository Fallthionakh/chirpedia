
CREATE INDEX IF NOT EXISTS idx_consultations_patient_date_active
  ON public.consultations (patient_id, date_consultation)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_consultations_date_active
  ON public.consultations (date_consultation)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_hospitalisations_patient_date_active
  ON public.hospitalisations (patient_id, date_entree)
  WHERE deleted_at IS NULL;

CREATE OR REPLACE FUNCTION public.rapport_consultations(_from date, _to date)
RETURNS TABLE(
  patient_id uuid,
  prenom text,
  nom text,
  numero_dossier text,
  date_naissance date,
  sexe public.sexe_type,
  tranche_age text,
  date_consultation date,
  diagnostic_principal text,
  statut text,
  is_new boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH periode AS (
    SELECT
      c.patient_id,
      c.date_consultation,
      c.diagnostic_principal,
      c.statut,
      p.prenom, p.nom, p.numero_dossier,
      p.date_naissance, p.sexe, p.tranche_age,
      ROW_NUMBER() OVER (PARTITION BY c.patient_id ORDER BY c.date_consultation) AS rn
    FROM public.consultations c
    JOIN public.patients p ON p.id = c.patient_id
    WHERE c.deleted_at IS NULL
      AND p.deleted_at IS NULL
      AND c.date_consultation >= _from
      AND c.date_consultation <= _to
  )
  SELECT
    pe.patient_id, pe.prenom, pe.nom, pe.numero_dossier,
    pe.date_naissance, pe.sexe, pe.tranche_age,
    pe.date_consultation, pe.diagnostic_principal, pe.statut::text,
    (pe.rn = 1 AND NOT EXISTS (
      SELECT 1 FROM public.consultations c2
      WHERE c2.patient_id = pe.patient_id
        AND c2.deleted_at IS NULL
        AND c2.date_consultation < _from
    )) AS is_new
  FROM periode pe;
$$;

REVOKE ALL ON FUNCTION public.rapport_consultations(date, date) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rapport_consultations(date, date) FROM anon;
GRANT EXECUTE ON FUNCTION public.rapport_consultations(date, date) TO authenticated, service_role;
