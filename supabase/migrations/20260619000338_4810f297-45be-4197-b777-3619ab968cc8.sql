CREATE OR REPLACE FUNCTION public.log_audit(_action text, _module text, _row_id uuid DEFAULT NULL, _details jsonb DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _id uuid;
BEGIN
  INSERT INTO public.audit_log (user_id, action, table_name, row_id, details)
  VALUES (auth.uid(), _action, _module, _row_id, _details)
  RETURNING id INTO _id;
  RETURN _id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.log_audit(text, text, uuid, jsonb) TO authenticated;