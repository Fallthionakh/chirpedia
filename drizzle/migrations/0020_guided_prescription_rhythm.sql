ALTER TABLE public.traitements ADD COLUMN rythme_prescription jsonb;
COMMENT ON COLUMN public.traitements.rythme_prescription IS 'Exact guided rhythm; legacy frequency and integer duration fields retained for older prescriptions.';
CREATE OR REPLACE FUNCTION public.validate_guided_prescription_rhythm() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE r jsonb; n numeric; i numeric; d numeric; end_at timestamptz;
BEGIN
  r := NEW.rythme_prescription;
  IF r IS NULL THEN RETURN NEW; END IF;
  IF jsonb_typeof(r) <> 'object' OR NOT (r ?& ARRAY['doses','interval','intervalUnit','duration','durationUnit']) OR (SELECT count(*) FROM jsonb_object_keys(r)) <> 5 THEN RAISE EXCEPTION 'Rythme de prescription invalide'; END IF;
  IF jsonb_typeof(r->'doses') <> 'number' OR jsonb_typeof(r->'interval') <> 'number' OR jsonb_typeof(r->'duration') <> 'number' OR jsonb_typeof(r->'intervalUnit') <> 'string' OR jsonb_typeof(r->'durationUnit') <> 'string' THEN RAISE EXCEPTION 'Valeurs de posologie invalides'; END IF;
  n := (r->>'doses')::numeric; i := (r->>'interval')::numeric; d := (r->>'duration')::numeric;
  IF n < 1 OR n > 24 OR n <> trunc(n) OR i <= 0 OR i > 525600 OR d <= 0 OR d > 525600 OR r->>'intervalUnit' NOT IN ('jour','heure','minute','mois') OR r->>'durationUnit' NOT IN ('jour','heure','minute','mois') THEN RAISE EXCEPTION 'Nombre de prises, intervalle ou durée invalide'; END IF;
  IF NEW.debut_at IS NULL THEN RAISE EXCEPTION 'Date de début obligatoire'; END IF;
  end_at := CASE r->>'durationUnit' WHEN 'jour' THEN NEW.debut_at + d * interval '24 hours' WHEN 'heure' THEN NEW.debut_at + d * interval '1 hour' WHEN 'minute' THEN NEW.debut_at + d * interval '1 minute' ELSE NEW.debut_at + trunc(d)::integer * interval '1 month' + (d-trunc(d)) * interval '30 days' END;
  IF end_at - NEW.debut_at > interval '365 days' THEN RAISE EXCEPTION 'La durée ne doit pas dépasser 365 jours'; END IF;
  IF NEW.nombre_prises IS DISTINCT FROM n::integer THEN RAISE EXCEPTION 'Nombre de prises incohérent'; END IF;
  IF NEW.duree_jours IS DISTINCT FROM ceil(extract(epoch FROM (end_at - NEW.debut_at))/86400)::integer THEN RAISE EXCEPTION 'Durée de prescription incohérente'; END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER validate_guided_prescription_rhythm BEFORE INSERT OR UPDATE ON public.traitements FOR EACH ROW EXECUTE FUNCTION public.validate_guided_prescription_rhythm();