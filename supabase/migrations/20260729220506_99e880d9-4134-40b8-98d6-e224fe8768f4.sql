CREATE TABLE public.archives_consultations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  numero_dossier text,
  nom text,
  prenom text,
  adresse text,
  age_texte text,
  sexe text,
  telephone text,
  revoyez_vous text,
  diagnostic text,
  mois_cs text,
  frequence text,
  annee integer,
  mois integer,
  age_mois numeric,
  age_unite text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.archives_consultations TO authenticated;
GRANT ALL ON public.archives_consultations TO service_role;

ALTER TABLE public.archives_consultations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Archives lisibles par les utilisateurs connectés"
ON public.archives_consultations FOR SELECT TO authenticated USING (true);

CREATE POLICY "Archives modifiables par les administrateurs"
ON public.archives_consultations FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'administrateur'))
WITH CHECK (public.has_role(auth.uid(), 'administrateur'));

CREATE INDEX idx_archives_annee ON public.archives_consultations (annee);
CREATE INDEX idx_archives_mois ON public.archives_consultations (mois);
CREATE INDEX idx_archives_nom ON public.archives_consultations (nom);
CREATE INDEX idx_archives_numero ON public.archives_consultations (numero_dossier);

CREATE TRIGGER update_archives_consultations_updated_at
BEFORE UPDATE ON public.archives_consultations
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();