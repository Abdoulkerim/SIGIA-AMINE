begin;

create or replace function public.get_arabic_level_assessment_form_options()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
  v_responsibilities jsonb := '[]'::jsonb;
begin
  select u.school_id into v_school
  from public.users u
  where u.id = auth.uid() and u.status = 'active'::app.user_status;

  if v_school is null or not (
    app.has_permission('arabic.manage', v_school) or app.is_super_admin()
  ) then
    raise exception 'Accès au formulaire Arabe refusé';
  end if;

  if to_regclass('public.arabic_level_subject_teacher_assignments') is not null then
    execute $query$
      select coalesce(jsonb_agg(jsonb_build_object(
        'level_id', a.arabic_level_id,
        'subject_id', a.subject_id,
        'teacher_id', a.teacher_id
      ) order by a.arabic_level_id, a.subject_id, a.teacher_id), '[]'::jsonb)
      from public.arabic_level_subject_teacher_assignments a
      where a.school_id = $1 and a.is_active
    $query$ into v_responsibilities using v_school;
  end if;

  return jsonb_build_object(
    'years', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', sy.id, 'name', sy.name, 'is_current', sy.is_current
      ) order by sy.start_date desc)
      from public.school_years sy where sy.school_id = v_school
    ), '[]'::jsonb),
    'periods', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', ap.id, 'name', ap.name, 'school_year_id', ap.school_year_id,
        'start_date', ap.start_date, 'end_date', ap.end_date, 'is_closed', ap.is_closed
      ) order by ap.sequence_no)
      from public.academic_periods ap
      join public.school_years sy on sy.id = ap.school_year_id
      where sy.school_id = v_school
    ), '[]'::jsonb),
    'levels', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', l.id, 'name', l.name, 'name_fr', l.name_fr,
        'code', l.code, 'education_stage', l.education_stage
      ) order by l.sequence_no, l.name)
      from public.arabic_levels l
      where l.school_id = v_school and l.is_active
        and (l.education_stage is null or app.can_access_education_stage(v_school, l.education_stage))
    ), '[]'::jsonb),
    'subjects', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'name', s.name, 'code', s.code,
        'education_stage', s.education_stage, 'weekly_hours', s.weekly_hours,
        'description', s.description, 'is_active', s.is_active
      ) order by s.name)
      from public.subjects s
      where s.school_id = v_school and s.domain = 'arabe'
    ), '[]'::jsonb),
    'teachers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id, 'first_name', e.first_name, 'last_name', e.last_name,
        'employee_number', e.employee_number
      ) order by e.last_name, e.first_name)
      from public.employees e
      join public.teacher_profiles tp on tp.employee_id = e.id
      where e.school_id = v_school and e.status = 'active'
    ), '[]'::jsonb),
    'responsibilities', v_responsibilities,
    'types', coalesce((
      select jsonb_agg(jsonb_build_object('id', at.id, 'name', at.name) order by at.name)
      from public.assessment_types at
      where at.school_id = v_school and at.is_active
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.get_arabic_subject_catalog()
returns table (
  id uuid,
  code text,
  name text,
  weekly_hours numeric,
  description text,
  is_active boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
begin
  select u.school_id into v_school
  from public.users u
  where u.id = auth.uid() and u.status = 'active'::app.user_status;

  if v_school is null or not (
    app.has_permission('arabic.manage', v_school) or app.is_super_admin()
  ) then
    raise exception 'Accès au catalogue des matières Arabe refusé';
  end if;

  return query
  select s.id, s.code, s.name, s.weekly_hours, s.description, s.is_active
  from public.subjects s
  where s.school_id = v_school and s.domain = 'arabe'
  order by s.name;
end;
$$;

create or replace function public.create_arabic_subject(
  p_code text,
  p_name text,
  p_weekly_hours numeric default null,
  p_description text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
  v_id uuid;
begin
  select u.school_id into v_school
  from public.users u
  where u.id = auth.uid() and u.status = 'active'::app.user_status;

  if v_school is null or not (
    app.has_permission('arabic.manage', v_school) or app.is_super_admin()
  ) then
    raise exception 'Accès à la création des matières Arabe refusé';
  end if;
  if p_code is null or length(trim(p_code)) not between 1 and 50
    or p_name is null or length(trim(p_name)) not between 1 and 120 then
    raise exception 'Code ou nom de matière invalide';
  end if;
  if p_weekly_hours is not null and p_weekly_hours <= 0 then
    raise exception 'Le volume horaire doit être positif';
  end if;

  insert into public.subjects (
    school_id, code, name, domain, coefficient, weekly_hours, description, is_active
  ) values (
    v_school, trim(p_code), trim(p_name), 'arabe', 1, p_weekly_hours,
    nullif(trim(p_description), ''), true
  )
  returning id into v_id;

  return v_id;
end;
$$;

create or replace function public.set_arabic_subject_active(
  p_subject_id uuid,
  p_is_active boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
  v_id uuid;
begin
  select u.school_id into v_school
  from public.users u
  where u.id = auth.uid() and u.status = 'active'::app.user_status;

  if v_school is null or not (
    app.has_permission('arabic.manage', v_school) or app.is_super_admin()
  ) then
    raise exception 'Accès aux matières Arabe refusé';
  end if;

  update public.subjects
  set is_active = p_is_active
  where id = p_subject_id and school_id = v_school and domain = 'arabe'
  returning id into v_id;
  if v_id is null then raise exception 'Matière Arabe introuvable'; end if;

  return v_id;
end;
$$;

revoke all on function public.get_arabic_subject_catalog() from public, anon;
revoke all on function public.get_arabic_level_assessment_form_options() from public, anon;
revoke all on function public.create_arabic_subject(text, text, numeric, text) from public, anon;
revoke all on function public.set_arabic_subject_active(uuid, boolean) from public, anon;
grant execute on function public.get_arabic_subject_catalog() to authenticated;
grant execute on function public.get_arabic_level_assessment_form_options() to authenticated;
grant execute on function public.create_arabic_subject(text, text, numeric, text) to authenticated;
grant execute on function public.set_arabic_subject_active(uuid, boolean) to authenticated;

notify pgrst, 'reload schema';
commit;
