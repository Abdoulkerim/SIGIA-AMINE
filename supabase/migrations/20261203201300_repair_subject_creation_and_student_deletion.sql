begin;

create or replace function public.create_subject(
  p_code text,
  p_name text,
  p_domain text default 'general',
  p_coefficient numeric default 1,
  p_weekly_hours numeric default null,
  p_description text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user public.users%rowtype;
  v_id uuid;
begin
  select *
  into v_user
  from public.users
  where id = (select auth.uid())
    and status = 'active';

  if v_user.id is null then
    raise exception 'AUTH_REQUIRED';
  end if;
  if not app.is_super_admin()
     and not app.has_permission('subjects.manage', v_user.school_id) then
    raise exception 'FORBIDDEN_SUBJECT_MANAGE';
  end if;

  if length(trim(coalesce(p_code, ''))) = 0 then raise exception 'SUBJECT_CODE_REQUIRED'; end if;
  if length(trim(coalesce(p_name, ''))) = 0 then raise exception 'SUBJECT_NAME_REQUIRED'; end if;
  if length(trim(coalesce(p_domain, ''))) = 0 then raise exception 'SUBJECT_DOMAIN_REQUIRED'; end if;
  if p_coefficient is null or p_coefficient <= 0 then raise exception 'SUBJECT_COEFFICIENT_INVALID'; end if;
  if p_weekly_hours is not null and p_weekly_hours <= 0 then raise exception 'SUBJECT_WEEKLY_HOURS_INVALID'; end if;

  insert into public.subjects(
    school_id, code, name, domain, coefficient, weekly_hours, description, is_active
  )
  values (
    v_user.school_id,
    trim(p_code),
    trim(p_name),
    lower(trim(p_domain)),
    p_coefficient,
    p_weekly_hours,
    nullif(trim(p_description), ''),
    true
  )
  returning id into v_id;

  return v_id;
end;
$$;

create or replace function public.delete_student(p_student_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
begin
  select student.school_id
  into v_school
  from public.students student
  where student.id = p_student_id;

  if v_school is null then
    raise exception 'STUDENT_NOT_FOUND';
  end if;
  if not app.is_super_admin()
     and not app.has_permission('students.manage', v_school) then
    raise exception 'FORBIDDEN_STUDENTS_MANAGE';
  end if;

  delete from public.students
  where id = p_student_id
    and school_id = v_school;
end;
$$;

revoke all on function public.create_subject(text, text, text, numeric, numeric, text) from public, anon;
grant execute on function public.create_subject(text, text, text, numeric, numeric, text) to authenticated;
revoke all on function public.delete_student(uuid) from public, anon;
grant execute on function public.delete_student(uuid) to authenticated;

insert into public.role_permissions (role_id, permission_id)
select role.id, permission.id
from public.roles role
join public.permissions permission on permission.code = 'subjects.manage'
where role.code in ('super_admin', 'founder', 'direction', 'admin', 'academic_director')
on conflict do nothing;

notify pgrst, 'reload schema';

commit;
