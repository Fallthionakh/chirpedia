CREATE FUNCTION public.cro_alias_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE cursor_value text; seen text[]:=ARRAY[]::text[]; next_value text;
BEGIN
 NEW.updated_by:=auth.uid(); NEW.updated_at:=now();
 IF TG_OP='UPDATE' AND (NEW.kind<>OLD.kind OR NEW.alias<>OLD.alias) THEN RAISE EXCEPTION 'Modifiez uniquement le rattachement du synonyme existant'; END IF;
 cursor_value:=lower(btrim(NEW.canonical)); seen:=array_append(seen,lower(btrim(NEW.alias)));
 LOOP
  IF cursor_value=ANY(seen) THEN RAISE EXCEPTION 'Rattachement circulaire interdit'; END IF;
  seen:=array_append(seen,cursor_value);
  SELECT lower(btrim(canonical)) INTO next_value FROM public.cro_reference_aliases WHERE kind=NEW.kind AND lower(btrim(alias))=cursor_value AND id<>NEW.id LIMIT 1;
  EXIT WHEN next_value IS NULL; cursor_value:=next_value;
 END LOOP;
 RETURN NEW;
END $$;
CREATE TRIGGER cro_alias_guard BEFORE INSERT OR UPDATE ON public.cro_reference_aliases FOR EACH ROW EXECUTE FUNCTION public.cro_alias_guard();