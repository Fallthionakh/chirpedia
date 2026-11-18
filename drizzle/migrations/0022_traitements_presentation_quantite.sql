ALTER TABLE public.traitements ADD COLUMN IF NOT EXISTS presentation text;
ALTER TABLE public.traitements ADD COLUMN IF NOT EXISTS quantite_achat numeric;
COMMENT ON COLUMN public.traitements.presentation IS 'Présentation du conditionnement pour l''ordonnance (ex. boîte, flacon, ampoule)';
COMMENT ON COLUMN public.traitements.quantite_achat IS 'Nombre de conditionnements à acheter indiqué sur l''ordonnance';