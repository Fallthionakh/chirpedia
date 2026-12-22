-- Une demande « À admettre » (pending_admission) est close automatiquement dès que le
-- patient a un séjour actif avec un lit, quel que soit le chemin d'admission
-- (bouton Admettre, « Désigner un autre patient » depuis les lits, nouvelle hospitalisation).
-- Les éléments rattachés à la demande (traitements, prescriptions, surveillance, consignes,
-- interventions) sont d'abord rattachés au séjour réel, puis la demande est soft-supprimée.

create or replace function public.hospi_guard_suppression()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if (new.deleted_at is distinct from old.deleted_at)
     and auth.uid() is not null
     and coalesce(current_setting('app.auto_admission', true), '') <> '1'
     and not public.has_any_role(auth.uid(), array['administrateur','infirmier','chirurgien']::public.app_role[]) then
    raise exception 'Suppression réservée aux administrateurs, infirmiers et médecins du service'
      using errcode = '42501';
  end if;
  return new;
end;
$function$;

create or replace function public.merge_pending_admissions(_stay uuid)
 returns integer
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  s record;
  p record;
  n integer := 0;
begin
  select id, patient_id into s from public.hospitalisations
   where id = _stay and deleted_at is null and pending_admission = false
     and date_sortie is null and coalesce(hospitalization_status, '') <> 'cloturee'
     and lit is not null and lit <> '';
  if not found then return 0; end if;

  perform set_config('app.auto_admission', '1', true);
  for p in select id from public.hospitalisations
            where patient_id = s.patient_id and id <> s.id
              and pending_admission = true and deleted_at is null loop
    update public.traitements set hospitalisation_id = s.id where hospitalisation_id = p.id;
    update public.prescriptions set hospitalisation_id = s.id where hospitalisation_id = p.id;
    update public.specialty_prescriptions set hospitalisation_id = s.id where hospitalisation_id = p.id;
    update public.hospital_surveillance set hospitalisation_id = s.id where hospitalisation_id = p.id;
    update public.patient_consignes set hospitalisation_id = s.id where hospitalisation_id = p.id;
    update public.interventions set hospitalisation_id = s.id where hospitalisation_id = p.id;
    update public.hospitalisations
       set deleted_at = now(),
           deleted_by = auth.uid(),
           deletion_reason = 'Admission réalisée : demande fusionnée dans le séjour ' || s.id
     where id = p.id;
    n := n + 1;
  end loop;
  perform set_config('app.auto_admission', '', true);
  return n;
end;
$function$;

create or replace function public.trg_merge_pending_admissions()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if new.pending_admission = false and new.deleted_at is null and new.date_sortie is null
     and coalesce(new.lit, '') <> '' then
    perform public.merge_pending_admissions(new.id);
  end if;
  return null;
end;
$function$;

drop trigger if exists trg_hospi_merge_pending on public.hospitalisations;
create trigger trg_hospi_merge_pending
  after insert or update of pending_admission, lit, date_sortie, deleted_at on public.hospitalisations
  for each row execute function public.trg_merge_pending_admissions();

revoke all on function public.merge_pending_admissions(uuid) from public, anon, authenticated;

-- Rattrapage des demandes déjà admises par un autre chemin.
select public.merge_pending_admissions(h.id)
  from public.hospitalisations h
 where h.pending_admission = false and h.deleted_at is null and h.date_sortie is null
   and coalesce(h.hospitalization_status, '') <> 'cloturee' and coalesce(h.lit, '') <> ''
   and exists (select 1 from public.hospitalisations q
                where q.patient_id = h.patient_id and q.id <> h.id
                  and q.pending_admission = true and q.deleted_at is null);
