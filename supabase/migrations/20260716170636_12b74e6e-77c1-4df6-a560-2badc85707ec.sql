
ALTER TABLE public.vpa_requests DROP CONSTRAINT IF EXISTS vpa_requests_decision_check;
ALTER TABLE public.vpa_requests ADD CONSTRAINT vpa_requests_decision_check CHECK (decision IS NULL OR decision = ANY (ARRAY['validee','non_validee','reportee','hospitaliser']));

ALTER TABLE public.vpa_requests DROP CONSTRAINT IF EXISTS vpa_requests_statut_check;
ALTER TABLE public.vpa_requests ADD CONSTRAINT vpa_requests_statut_check CHECK (statut = ANY (ARRAY['nouvelle','rdv_non_fixe','rdv_fixe','exams_attente','exams_disponibles','vpa_en_cours','validee','non_validee','reportee','hospitaliser','annulee']));

CREATE OR REPLACE FUNCTION public.vpa_validate_decision()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.decision IN ('non_validee','reportee','hospitaliser') THEN
    IF NEW.motif IS NULL OR length(trim(NEW.motif)) = 0 THEN
      RAISE EXCEPTION 'Un motif est obligatoire pour cette décision';
    END IF;
    IF NEW.decision <> 'hospitaliser' AND NEW.motif_categorie IS NULL THEN
      RAISE EXCEPTION 'La catégorie du motif est obligatoire lorsque la décision est non validée ou reportée';
    END IF;
    IF NEW.decision = 'reportee' AND NEW.nouvelle_date_proposee IS NULL THEN
      RAISE EXCEPTION 'Une nouvelle date est obligatoire lorsque la VPA est reportée';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.vpa_compute_statut()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.statut = 'annulee' THEN
    RETURN NEW;
  END IF;
  IF NEW.decision = 'validee' THEN
    NEW.statut := 'validee';
  ELSIF NEW.decision = 'non_validee' THEN
    NEW.statut := 'non_validee';
  ELSIF NEW.decision = 'reportee' THEN
    NEW.statut := 'reportee';
  ELSIF NEW.decision = 'hospitaliser' THEN
    NEW.statut := 'hospitaliser';
  ELSIF NEW.date_realisation_vpa IS NOT NULL THEN
    NEW.statut := 'vpa_en_cours';
  ELSIF NEW.rdv_statut = 'venu' THEN
    NEW.statut := 'vpa_en_cours';
  ELSIF NEW.rdv_statut IN ('fixe','absent','reporte') THEN
    NEW.statut := 'rdv_fixe';
  ELSE
    NEW.statut := 'rdv_non_fixe';
  END IF;
  RETURN NEW;
END;
$function$;
