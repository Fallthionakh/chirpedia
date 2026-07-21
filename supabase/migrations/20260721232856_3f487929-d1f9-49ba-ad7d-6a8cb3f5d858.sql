
UPDATE public.hospitalisations h
SET deleted_at = p.deleted_at,
    deletion_reason = COALESCE(h.deletion_reason, 'Cascade: ' || COALESCE(p.deletion_reason, 'patient supprimé')),
    deleted_by = COALESCE(h.deleted_by, p.deleted_by)
FROM public.patients p
WHERE p.id = h.patient_id AND p.deleted_at IS NOT NULL AND h.deleted_at IS NULL;

UPDATE public.consultations c
SET deleted_at = p.deleted_at,
    deletion_reason = COALESCE(c.deletion_reason, 'Cascade: ' || COALESCE(p.deletion_reason, 'patient supprimé')),
    deleted_by = COALESCE(c.deleted_by, p.deleted_by)
FROM public.patients p
WHERE p.id = c.patient_id AND p.deleted_at IS NOT NULL AND c.deleted_at IS NULL;

UPDATE public.interventions i
SET deleted_at = p.deleted_at,
    deletion_reason = COALESCE(i.deletion_reason, 'Cascade: ' || COALESCE(p.deletion_reason, 'patient supprimé')),
    deleted_by = COALESCE(i.deleted_by, p.deleted_by)
FROM public.patients p
WHERE p.id = i.patient_id AND p.deleted_at IS NOT NULL AND i.deleted_at IS NULL;

UPDATE public.vpa_requests v
SET deleted_at = p.deleted_at,
    deletion_reason = COALESCE(v.deletion_reason, 'Cascade: ' || COALESCE(p.deletion_reason, 'patient supprimé')),
    deleted_by = COALESCE(v.deleted_by, p.deleted_by)
FROM public.patients p
WHERE p.id = v.patient_id AND p.deleted_at IS NOT NULL AND v.deleted_at IS NULL;

UPDATE public.programmation_interventions pi
SET deleted_at = p.deleted_at,
    deletion_reason = COALESCE(pi.deletion_reason, 'Cascade: ' || COALESCE(p.deletion_reason, 'patient supprimé')),
    deleted_by = COALESCE(pi.deleted_by, p.deleted_by)
FROM public.patients p
WHERE p.id = pi.patient_id AND p.deleted_at IS NOT NULL AND pi.deleted_at IS NULL;
