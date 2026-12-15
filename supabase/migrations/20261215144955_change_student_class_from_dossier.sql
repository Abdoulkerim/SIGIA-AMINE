begin;

create or replace function app.change_student_class_from_dossier(
  p_student_id uuid,
  p_enrollment_id uuid,
  p_class_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_enrollment public.enrollments%rowtype;
  v_class public.classes%rowtype;
begin
  if auth.uid() is null then
    raise exception 'AUTHENTICATION_REQUIRED';
  end if;

  select * into v_enrollment
  from public.enrollments
  where id = p_enrollment_id
    and student_id = p_student_id
  for update;

  if not found then
    raise exception 'ENROLLMENT_NOT_FOUND';
  end if;

  if not (app.has_permission('students.manage', v_enrollment.school_id) or app.is_super_admin()) then
    raise exception 'FORBIDDEN_STUDENT_MANAGE';
  end if;

  if v_enrollment.status not in ('pending', 'approved', 'enrolled') then
    raise exception 'ENROLLMENT_NOT_EDITABLE';
  end if;

  select * into v_class
  from public.classes
  where id = p_class_id
    and school_id = v_enrollment.school_id
    and school_year_id = v_enrollment.school_year_id
  for update;

  if not found then
    raise exception 'CLASS_SCHOOL_YEAR_MISMATCH';
  end if;

  update public.enrollments
  set class_id = v_class.id,
      requested_level_id = v_class.level_id,
      updated_at = now()
  where id = v_enrollment.id;
end;
$$;

revoke all on function app.change_student_class_from_dossier(uuid, uuid, uuid) from public, anon;
grant execute on function app.change_student_class_from_dossier(uuid, uuid, uuid) to authenticated;

create or replace function public.change_student_class_from_dossier(
  p_student_id uuid,
  p_enrollment_id uuid,
  p_class_id uuid
)
returns void
language sql
security invoker
set search_path = ''
as $$
  select app.change_student_class_from_dossier(p_student_id, p_enrollment_id, p_class_id);
$$;

revoke all on function public.change_student_class_from_dossier(uuid, uuid, uuid) from public, anon;
grant execute on function public.change_student_class_from_dossier(uuid, uuid, uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
