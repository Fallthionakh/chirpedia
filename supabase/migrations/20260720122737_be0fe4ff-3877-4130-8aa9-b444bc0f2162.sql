ALTER TABLE public.rendez_vous ADD COLUMN IF NOT EXISTS sous_motif text;
ALTER TABLE public.rendez_vous DROP CONSTRAINT IF EXISTS rendez_vous_sous_motif_check;
ALTER TABLE public.rendez_vous ADD CONSTRAINT rendez_vous_sous_motif_check CHECK (sous_motif IS NULL OR sous_motif IN ('suivi','programmation','au_besoin'));
CREATE INDEX IF NOT EXISTS rendez_vous_sous_motif_idx ON public.rendez_vous (sous_motif);