ALTER TABLE public.traitements ADD COLUMN IF NOT EXISTS prescripteur_nom text;
ALTER TABLE public.prescriptions ADD COLUMN IF NOT EXISTS prescripteur_nom text;
ALTER TABLE public.traitement_executions ADD COLUMN IF NOT EXISTS executant_nom text;