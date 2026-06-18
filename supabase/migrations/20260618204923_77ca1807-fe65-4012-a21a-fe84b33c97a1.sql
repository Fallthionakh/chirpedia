
CREATE TABLE public.beds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service text NOT NULL,
  room text,
  label text NOT NULL,
  status text NOT NULL DEFAULT 'actif',
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (service, label)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.beds TO authenticated;
GRANT ALL ON public.beds TO service_role;

ALTER TABLE public.beds ENABLE ROW LEVEL SECURITY;

CREATE POLICY "beds_authenticated_all" ON public.beds
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE INDEX beds_service_idx ON public.beds(service);
CREATE INDEX beds_status_idx ON public.beds(status);

CREATE TRIGGER beds_updated_at
  BEFORE UPDATE ON public.beds
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
