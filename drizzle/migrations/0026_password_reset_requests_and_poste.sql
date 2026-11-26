ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS poste text
  CHECK (poste IS NULL OR poste IN ('chef_de_service','surveillant_de_service','major_de_service','chef_de_division','chef_d_unite','chef_d_equipe','agent_de_service'));

CREATE OR REPLACE FUNCTION public.can_manage_password_resets(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(_user_id, 'administrateur')
    OR (public.has_role(_user_id, 'chirurgien')
        AND EXISTS (SELECT 1 FROM public.profiles WHERE id = _user_id AND poste = 'chef_de_service'))
$$;

CREATE TABLE public.password_reset_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  email text NOT NULL,
  status text NOT NULL DEFAULT 'en_attente' CHECK (status IN ('en_attente','traitee')),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  resolved_by uuid
);
GRANT SELECT, UPDATE ON public.password_reset_requests TO authenticated;
GRANT ALL ON public.password_reset_requests TO service_role;
ALTER TABLE public.password_reset_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Managers read reset requests" ON public.password_reset_requests
  FOR SELECT TO authenticated USING (public.can_manage_password_resets(auth.uid()));
CREATE POLICY "Managers resolve reset requests" ON public.password_reset_requests
  FOR UPDATE TO authenticated USING (public.can_manage_password_resets(auth.uid()))
  WITH CHECK (public.can_manage_password_resets(auth.uid()));