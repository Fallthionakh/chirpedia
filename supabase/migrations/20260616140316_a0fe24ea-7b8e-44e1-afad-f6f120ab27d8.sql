
-- Statut consultations
ALTER TABLE public.consultations
  ADD COLUMN IF NOT EXISTS statut TEXT NOT NULL DEFAULT 'en_cours'
  CHECK (statut IN ('en_cours','termine'));

-- Champs VPA dans prescriptions
ALTER TABLE public.prescriptions
  ADD COLUMN IF NOT EXISTS numero_vpa TEXT,
  ADD COLUMN IF NOT EXISTS date_vpa DATE,
  ADD COLUMN IF NOT EXISTS decision_vpa TEXT CHECK (decision_vpa IN ('apte','non_apte'));
