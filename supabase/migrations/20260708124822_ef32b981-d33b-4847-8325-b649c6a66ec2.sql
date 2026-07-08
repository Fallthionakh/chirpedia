
CREATE TABLE public.regions_anatomiques (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nom text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.regions_anatomiques TO authenticated;
GRANT ALL ON public.regions_anatomiques TO service_role;
ALTER TABLE public.regions_anatomiques ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Lecture regions authentifies" ON public.regions_anatomiques FOR SELECT TO authenticated USING (true);
CREATE POLICY "Ajout regions authentifies" ON public.regions_anatomiques FOR INSERT TO authenticated WITH CHECK (true);

INSERT INTO public.regions_anatomiques (nom) VALUES
  ('Épaule'), ('Bras'), ('Coude'), ('Avant-bras'), ('Poignet'), ('Main'), ('Doigts'),
  ('Hanche'), ('Cuisse'), ('Genou'), ('Jambe'), ('Cheville'), ('Pied'), ('Orteils'),
  ('Rachis cervical'), ('Rachis dorsal'), ('Rachis lombaire'), ('Bassin'), ('Thorax'), ('Abdomen')
ON CONFLICT (nom) DO NOTHING;
