ALTER TABLE public.password_reset_requests ADD COLUMN IF NOT EXISTS proposed_secret text;
REVOKE SELECT, UPDATE ON public.password_reset_requests FROM authenticated, anon;
GRANT SELECT (id, user_id, email, status, created_at, resolved_at, resolved_by) ON public.password_reset_requests TO authenticated;
GRANT UPDATE (status, resolved_at, resolved_by) ON public.password_reset_requests TO authenticated;
GRANT ALL ON public.password_reset_requests TO service_role;