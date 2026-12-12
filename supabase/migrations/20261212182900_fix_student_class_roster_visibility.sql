begin;

create or replace function public.get_student_class_roster(p_school_year_id uuid)
returns table (
  student_id uuid,
  class_id uuid,
  class_name text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school_id uuid;
begin
  select u.school_id into v_school_id
  from public.users u
  where u.id = auth.uid()
    and u.status = 'active'::app.user_status;

  if v_school_id is null or not (
    app.has_permission('students.view', v_school_id)
    or app.has_permission('students.manage', v_school_id)
    or app.has_role_code('direction', v_school_id)
    or app.has_role_code('founder', v_school_id)
    or app.is_super_admin()
  ) then
    raise exception 'Accès à la liste des élèves par classe refusé'
      using errcode = '42501';
  end if;

  if p_school_year_id is null or not exists (
    select 1
    from public.school_years sy
    where sy.id = p_school_year_id
      and sy.school_id = v_school_id
  ) then
    raise exception 'Année scolaire introuvable'
      using errcode = '22023';
  end if;

  return query
  select e.student_id, e.class_id, c.name
  from public.enrollments e
  join public.classes c
    on c.id = e.class_id
   and c.school_id = e.school_id
  where e.school_id = v_school_id
    and e.school_year_id = p_school_year_id
    and e.status in ('approved', 'enrolled')
  order by c.name, c.code;
end;
$$;

revoke all on function public.get_student_class_roster(uuid) from public, anon;
grant execute on function public.get_student_class_roster(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
