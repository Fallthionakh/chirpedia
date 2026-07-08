ALTER TYPE public.devenir_patient ADD VALUE IF NOT EXISTS 'rdv_suivi';
ALTER TYPE public.devenir_patient ADD VALUE IF NOT EXISTS 'etat_stable';
ALTER TYPE public.devenir_patient ADD VALUE IF NOT EXISTS 'hospitalise';