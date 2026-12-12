begin;

create or replace function public.finalize_enrollment(
  p_enrollment_id uuid,
  p_class_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_school_id uuid;
  v_enrollment public.enrollments%rowtype;
begin
  if v_user_id is null then
    raise exception 'FORBIDDEN_ENROLLMENT_MANAGE';
  end if;

  if p_enrollment_id is null then
    raise exception 'ENROLLMENT_NOT_FOUND';
  end if;

  if p_class_id is null then
    raise exception 'CLASS_REQUIRED_TO_FINALIZE';
  end if;

  select e.school_id
    into v_school_id
    from public.enrollments as e
   where e.id = p_enrollment_id;

  if not found then
    raise exception 'ENROLLMENT_NOT_FOUND';
  end if;

  if not coalesce(app.has_permission('enrollments.manage', v_school_id), false)
     and not coalesce(app.is_super_admin(), false) then
    raise exception 'FORBIDDEN_ENROLLMENT_MANAGE';
  end if;

  select e.*
    into v_enrollment
    from public.enrollments as e
   where e.id = p_enrollment_id
   for update;

  if not found then
    raise exception 'ENROLLMENT_NOT_FOUND';
  end if;

  if not coalesce(app.has_permission('enrollments.manage', v_enrollment.school_id), false)
     and not coalesce(app.is_super_admin(), false) then
    raise exception 'FORBIDDEN_ENROLLMENT_MANAGE';
  end if;

  perform 1
    from public.classes as c
   where c.id = p_class_id
     and c.school_id = v_enrollment.school_id
     and c.school_year_id = v_enrollment.school_year_id
   for update;

  if not found then
    raise exception 'CLASS_NOT_VALID_FOR_ENROLLMENT';
  end if;

  if v_enrollment.status is null
     or v_enrollment.status not in ('pending', 'approved') then
    raise exception 'ENROLLMENT_NOT_READY_TO_FINALIZE';
  end if;

  if v_enrollment.status = 'pending' then
    update public.enrollments
       set class_id = p_class_id,
           status = 'approved',
           updated_at = pg_catalog.now()
     where id = p_enrollment_id;
  else
    update public.enrollments
       set class_id = p_class_id,
           updated_at = pg_catalog.now()
     where id = p_enrollment_id;
  end if;

  update public.enrollments
     set status = 'enrolled',
         updated_at = pg_catalog.now()
   where id = p_enrollment_id;

  return pg_catalog.jsonb_build_object(
    'enrollment_id', p_enrollment_id,
    'status', 'enrolled'
  );
end;
$$;

revoke all on function public.finalize_enrollment(uuid, uuid) from public, anon;
grant execute on function public.finalize_enrollment(uuid, uuid) to authenticated, service_role;

notify pgrst, 'reload schema';
commit;
