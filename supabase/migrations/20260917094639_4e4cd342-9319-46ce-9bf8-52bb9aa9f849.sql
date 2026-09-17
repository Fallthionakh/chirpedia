CREATE OR REPLACE FUNCTION public.staff_names(_ids uuid[])
RETURNS TABLE(id uuid, prenom text, nom text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.prenom, p.nom
  FROM public.profiles p
  WHERE p.id = ANY(_ids)
$$;

REVOKE ALL ON FUNCTION public.staff_names(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.staff_names(uuid[]) TO authenticated;