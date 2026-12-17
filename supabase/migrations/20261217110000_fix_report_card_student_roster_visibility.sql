begin;

create or replace function public.get_report_card_enrollments(p_school_year_ids uuid[])
returns table (
  student_id uuid,
  class_id uuid,
  school_year_id uuid,
  first_name text,
  last_name text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_school_id uuid;
begin
  select u.school_id into v_school_id
  from public.users u
  where u.id = (select auth.uid()) and u.status = 'active';
  if v_school_id is null then raise exception 'SCHOOL_CONTEXT_REQUIRED'; end if;
  if not app.is_super_admin() and not app.has_permission('report_cards.generate', v_school_id) then
    raise exception 'PERMISSION_REQUIRED: report_cards.generate';
  end if;

  return query
  select e.student_id, e.class_id, e.school_year_id, s.first_name, s.last_name
  from public.enrollments e
  join public.school_years sy on sy.id = e.school_year_id and sy.school_id = v_school_id
  join public.classes c on c.id = e.class_id and c.school_id = v_school_id
    and c.school_year_id = e.school_year_id
  join public.students s on s.id = e.student_id and s.school_id = v_school_id
  where e.school_id = v_school_id
    and e.status = 'enrolled'
    and app.can_access_education_stage(v_school_id, s.education_stage)
    and e.school_year_id = any(coalesce(p_school_year_ids, array[]::uuid[]))
  order by e.school_year_id, c.name, s.last_name, s.first_name, e.student_id;
end;
$$;

revoke all on function public.get_report_card_enrollments(uuid[]) from public, anon;
grant execute on function public.get_report_card_enrollments(uuid[]) to authenticated;

notify pgrst, 'reload schema';

commit;
