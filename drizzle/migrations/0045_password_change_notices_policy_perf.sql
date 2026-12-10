ALTER POLICY "Managers read password change notices" ON public.password_change_notices
  USING ((select public.can_manage_password_resets((select auth.uid()))));
ALTER POLICY "Managers mark password change notices seen" ON public.password_change_notices
  USING ((select public.can_manage_password_resets((select auth.uid()))))
  WITH CHECK ((select public.can_manage_password_resets((select auth.uid()))));