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
        'employee_number', e.employee_number, 'status', e.status,
        'speciality', tp.speciality
      ) order by e.last_name, e.first_name)
      from public.employees e
      join public.teacher_profiles tp on tp.employee_id = e.id
      where e.school_id = v_school
        and (
          concat_ws(' ', tp.speciality, tp.pedagogical_role, tp.diploma)
            ilike any (array['%arabe%', '%arabic%', '%عربي%', '%عربية%'])
          or exists (
            select 1 from public.arabic_level_subject_teacher_assignments a
            where a.school_id = v_school and a.teacher_id = e.id
          )
          or exists (
            select 1 from public.student_arabic sa
            where sa.school_id = v_school and sa.assigned_teacher_id = e.id
          )
        )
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

create or replace function public.get_arabic_teacher_candidates()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
  v_teachers jsonb;
begin
  select u.school_id into v_school
  from public.users u
  where u.id = auth.uid() and u.status = 'active'::app.user_status;

  if v_school is null or not (
    app.has_permission('arabic.manage', v_school) or app.is_super_admin()
  ) then
    raise exception 'Accès à la liste des enseignants refusé';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', e.id,
    'first_name', e.first_name,
    'last_name', e.last_name,
    'employee_number', e.employee_number,
    'speciality', tp.speciality
  ) order by e.last_name, e.first_name), '[]'::jsonb)
  into v_teachers
  from public.employees e
  join public.teacher_profiles tp on tp.employee_id = e.id
  where e.school_id = v_school and e.status = 'active'
    and not (
      concat_ws(' ', tp.speciality, tp.pedagogical_role, tp.diploma)
        ilike any (array['%arabe%', '%arabic%', '%عربي%', '%عربية%'])
      or exists (
        select 1 from public.arabic_level_subject_teacher_assignments a
        where a.school_id = v_school and a.teacher_id = e.id
      )
      or exists (
        select 1 from public.student_arabic sa
        where sa.school_id = v_school and sa.assigned_teacher_id = e.id
      )
    );

  return v_teachers;
end;
$$;

create or replace function public.create_arabic_teacher(
  p_employee_number text,
  p_first_name text,
  p_last_name text,
  p_phone text default null,
  p_email text default null,
  p_diploma text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
  v_employee_id uuid;
begin
  select u.school_id into v_school
  from public.users u
  where u.id = auth.uid() and u.status = 'active'::app.user_status;

  if v_school is null or not (
    app.has_permission('arabic.manage', v_school) or app.is_super_admin()
  ) then
    raise exception 'Accès à la création des enseignants Arabe refusé';
  end if;
  if nullif(trim(p_employee_number), '') is null
    or length(trim(p_employee_number)) > 50
    or nullif(trim(p_first_name), '') is null
    or length(trim(p_first_name)) > 120
    or nullif(trim(p_last_name), '') is null
    or length(trim(p_last_name)) > 120 then
    raise exception 'Matricule, prénom et nom sont obligatoires';
  end if;
  if p_email is not null and length(trim(p_email)) > 254 then
    raise exception 'Adresse e-mail invalide';
  end if;
  if p_phone is not null and length(trim(p_phone)) > 50 then
    raise exception 'Numéro de téléphone invalide';
  end if;
  if p_diploma is not null and length(trim(p_diploma)) > 255 then
    raise exception 'Diplôme ou qualification invalide';
  end if;

  insert into public.employees (
    school_id, employee_number, first_name, last_name, job_title,
    department, qualification, phone, email, status
  ) values (
    v_school, trim(p_employee_number), trim(p_first_name), trim(p_last_name),
    'Enseignant Arabe', 'Arabe', nullif(trim(p_diploma), ''),
    nullif(trim(p_phone), ''), nullif(trim(p_email), ''), 'active'
  )
  returning id into v_employee_id;

  insert into public.teacher_profiles (
    employee_id, speciality, diploma, pedagogical_role
  ) values (
    v_employee_id, 'Arabe', nullif(trim(p_diploma), ''), 'Enseignant Arabe'
  );

  return v_employee_id;
end;
$$;

create or replace function public.add_existing_arabic_teacher(p_employee_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
  v_employee public.employees%rowtype;
  v_profile public.teacher_profiles%rowtype;
begin
  select u.school_id into v_school
  from public.users u
  where u.id = auth.uid() and u.status = 'active'::app.user_status;

  if v_school is null or not (
    app.has_permission('arabic.manage', v_school) or app.is_super_admin()
  ) then
    raise exception 'Accès à la gestion des enseignants Arabe refusé';
  end if;

  select * into v_employee
  from public.employees e
  where e.id = p_employee_id and e.school_id = v_school and e.status = 'active';
  if not found then raise exception 'Enseignant actif introuvable'; end if;

  select * into v_profile
  from public.teacher_profiles tp
  where tp.employee_id = p_employee_id
  for update;
  if not found then raise exception 'Un profil enseignant est requis'; end if;
  if concat_ws(' ', v_profile.speciality, v_profile.pedagogical_role, v_profile.diploma)
      ilike any (array['%arabe%', '%arabic%', '%عربي%', '%عربية%'])
    or exists (
      select 1 from public.arabic_level_subject_teacher_assignments a
      where a.school_id = v_school and a.teacher_id = p_employee_id
    )
    or exists (
      select 1 from public.student_arabic sa
      where sa.school_id = v_school and sa.assigned_teacher_id = p_employee_id
    ) then
    raise exception 'Cet enseignant figure déjà dans la liste Arabe';
  end if;

  update public.teacher_profiles
  set speciality = concat_ws(' / ', nullif(trim(v_profile.speciality), ''), 'Arabe'),
      pedagogical_role = coalesce(nullif(trim(v_profile.pedagogical_role), ''), 'Enseignant Arabe')
  where employee_id = p_employee_id;

  return p_employee_id;
end;
$$;

create or replace function public.set_arabic_level_subject_teacher_assignment_active(
  p_assignment_id uuid,
  p_is_active boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
  v_assignment_school uuid;
  v_stage text;
  v_updated_id uuid;
begin
  select u.school_id into v_school
  from public.users u
  where u.id = auth.uid() and u.status = 'active'::app.user_status;

  if v_school is null or not (
    app.has_permission('arabic.manage', v_school) or app.is_super_admin()
  ) then
    raise exception 'Accès aux affectations Arabe refusé';
  end if;

  select a.school_id, l.education_stage
    into v_assignment_school, v_stage
  from public.arabic_level_subject_teacher_assignments a
  join public.arabic_levels l on l.id = a.arabic_level_id
  where a.id = p_assignment_id
  for update of a;

  if not found or v_assignment_school <> v_school then
    raise exception 'Affectation Arabe introuvable dans cet établissement';
  end if;
  if v_stage is not null and not app.can_access_education_stage(v_school, v_stage) then
    raise exception 'Cette affectation est hors du cycle autorisé';
  end if;

  update public.arabic_level_subject_teacher_assignments a
  set is_active = p_is_active
  where a.id = p_assignment_id and a.school_id = v_school
  returning a.id into v_updated_id;

  if v_updated_id is null then raise exception 'Affectation Arabe introuvable'; end if;
  return v_updated_id;
end;
$$;

create or replace function public.delete_arabic_level_subject_teacher_assignment(p_assignment_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
  v_assignment_school uuid;
  v_stage text;
  v_deleted_id uuid;
begin
  select u.school_id into v_school
  from public.users u
  where u.id = auth.uid() and u.status = 'active'::app.user_status;

  if v_school is null or not (
    app.has_permission('arabic.manage', v_school) or app.is_super_admin()
  ) then
    raise exception 'Accès à la suppression des affectations Arabe refusé';
  end if;

  select a.school_id, l.education_stage
    into v_assignment_school, v_stage
  from public.arabic_level_subject_teacher_assignments a
  join public.arabic_levels l on l.id = a.arabic_level_id
  where a.id = p_assignment_id
  for update of a;

  if not found or v_assignment_school <> v_school then
    raise exception 'Affectation Arabe introuvable dans cet établissement';
  end if;
  if v_stage is not null and not app.can_access_education_stage(v_school, v_stage) then
    raise exception 'Cette affectation est hors du cycle autorisé';
  end if;

  delete from public.arabic_level_subject_teacher_assignments a
  where a.id = p_assignment_id and a.school_id = v_school
  returning a.id into v_deleted_id;

  if v_deleted_id is null then raise exception 'Affectation Arabe introuvable'; end if;
  return v_deleted_id;
end;
$$;

revoke all on function public.get_arabic_teacher_candidates() from public, anon;
revoke all on function public.create_arabic_teacher(text, text, text, text, text, text) from public, anon;
revoke all on function public.add_existing_arabic_teacher(uuid) from public, anon;
revoke all on function public.set_arabic_level_subject_teacher_assignment_active(uuid, boolean) from public, anon;
revoke all on function public.delete_arabic_level_subject_teacher_assignment(uuid) from public, anon;
grant execute on function public.get_arabic_teacher_candidates() to authenticated;
grant execute on function public.create_arabic_teacher(text, text, text, text, text, text) to authenticated;
grant execute on function public.add_existing_arabic_teacher(uuid) to authenticated;
grant execute on function public.set_arabic_level_subject_teacher_assignment_active(uuid, boolean) to authenticated;
grant execute on function public.delete_arabic_level_subject_teacher_assignment(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
