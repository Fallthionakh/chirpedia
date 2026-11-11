CREATE FUNCTION public.import_cro_references(_rows jsonb) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb; rid uuid; n integer:=0;
BEGIN
 IF NOT public.has_any_role(auth.uid(),ARRAY['administrateur','chirurgien']::public.app_role[]) THEN RAISE EXCEPTION 'Import non autorisé'; END IF;
 IF jsonb_typeof(_rows)<>'array' OR jsonb_array_length(_rows)>200 THEN RAISE EXCEPTION 'Lot invalide (200 maximum)'; END IF;
 FOR r IN SELECT value FROM jsonb_array_elements(_rows) LOOP
  rid:=NULL;
  INSERT INTO public.cro_references(source_key,category,diagnostic,indication,exploration,gestes,abord,extraction_quality)
  VALUES(r->>'source_key',coalesce(r->>'category',''),coalesce(r->>'diagnostic',''),coalesce(r->>'indication',''),coalesce(r->>'exploration',''),coalesce(r->>'gestes',''),coalesce(r->>'abord',''),coalesce(r->>'extraction_quality',''))
  ON CONFLICT(source_key) DO NOTHING RETURNING id INTO rid;
  IF rid IS NOT NULL THEN
   INSERT INTO public.cro_reference_sources(reference_id,origin,original_data) VALUES(rid,coalesce(r->>'origin',''),r); n:=n+1;
  END IF;
 END LOOP;
 RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.import_cro_references(jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.import_cro_references(jsonb) TO authenticated;
