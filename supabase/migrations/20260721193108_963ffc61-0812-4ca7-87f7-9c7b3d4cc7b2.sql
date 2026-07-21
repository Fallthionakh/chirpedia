
ALTER TABLE public.hospitalisations
  ADD COLUMN IF NOT EXISTS type_sejour text NOT NULL DEFAULT 'hospitalisation',
  ADD COLUMN IF NOT EXISTS pending_admission boolean NOT NULL DEFAULT false;

ALTER TABLE public.hospitalisations DROP CONSTRAINT IF EXISTS hospitalisations_type_sejour_check;
ALTER TABLE public.hospitalisations
  ADD CONSTRAINT hospitalisations_type_sejour_check
  CHECK (type_sejour IN ('hospitalisation','observation'));

CREATE INDEX IF NOT EXISTS idx_hospitalisations_pending
  ON public.hospitalisations(pending_admission)
  WHERE pending_admission = true AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_hospitalisations_type_sejour
  ON public.hospitalisations(type_sejour)
  WHERE deleted_at IS NULL;

ALTER TABLE public.consultations DROP CONSTRAINT IF EXISTS consultations_statut_check;
ALTER TABLE public.consultations
  ADD CONSTRAINT consultations_statut_check
  CHECK (statut = ANY (ARRAY['en_cours'::text, 'termine'::text, 'arrive_decede'::text, 'hospitalise'::text, 'observation'::text]));
