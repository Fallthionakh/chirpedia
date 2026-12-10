CREATE TABLE public.password_change_notices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  email text,
  changed_at timestamptz NOT NULL DEFAULT now(),
  seen_at timestamptz,
  seen_by uuid
);
CREATE INDEX password_change_notices_unseen_idx ON public.password_change_notices (changed_at DESC) WHERE seen_at IS NULL;
GRANT SELECT ON public.password_change_notices TO authenticated;
GRANT UPDATE (seen_at, seen_by) ON public.password_change_notices TO authenticated;
GRANT ALL ON public.password_change_notices TO service_role;
ALTER TABLE public.password_change_notices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Managers read password change notices" ON public.password_change_notices
  FOR SELECT TO authenticated USING (public.can_manage_password_resets(auth.uid()));
CREATE POLICY "Managers mark password change notices seen" ON public.password_change_notices
  FOR UPDATE TO authenticated USING (public.can_manage_password_resets(auth.uid()))
  WITH CHECK (public.can_manage_password_resets(auth.uid()));