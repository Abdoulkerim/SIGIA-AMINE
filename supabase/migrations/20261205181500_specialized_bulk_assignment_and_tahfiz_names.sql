begin;

alter table public.tahfiz_levels
  add column if not exists name_fr text;

update public.tahfiz_levels
set name_fr = name
where name_fr is null;

alter table public.student_tahfiz
  add column if not exists arabic_full_name text;

create or replace function public.create_tahfiz_level(
  p_code text,
  p_name text,
  p_french_name text,
  p_sequence_no integer default 0,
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
    app.has_permission('tahfiz.manage', v_school) or app.is_super_admin()
  ) then
    raise exception 'FORBIDDEN_TAHFIZ_MANAGE';
  end if;
  if length(trim(coalesce(p_code, ''))) = 0
    or length(trim(coalesce(p_name, ''))) = 0
    or length(trim(coalesce(p_french_name, ''))) = 0 then
    raise exception 'TAHFIZ_LEVEL_FIELDS_REQUIRED';
  end if;
  if length(trim(p_code)) > 60 or length(trim(p_name)) > 160
    or length(trim(p_french_name)) > 160 then
    raise exception 'TAHFIZ_LEVEL_FIELDS_TOO_LONG';
  end if;
  if coalesce(p_sequence_no, -1) < 0 then
    raise exception 'TAHFIZ_LEVEL_ORDER_INVALID';
  end if;

  insert into public.tahfiz_levels(school_id, code, name, name_fr, sequence_no, description)
  values (
    v_school, trim(p_code), trim(p_name), trim(p_french_name),
    coalesce(p_sequence_no, 0), nullif(trim(p_description), '')
  )
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.update_tahfiz_level(
  p_level_id uuid,
  p_code text,
  p_name text,
  p_french_name text,
  p_sequence_no integer default 0,
  p_description text default null,
  p_is_active boolean default true
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
  v_user_school uuid;
begin
  select school_id into v_school
  from public.tahfiz_levels
  where id = p_level_id;
  if v_school is null then
    raise exception 'TAHFIZ_LEVEL_NOT_FOUND';
  end if;

  select school_id into v_user_school
  from public.users
  where id = auth.uid() and status = 'active'::app.user_status;
  if not app.is_super_admin()
    and (v_user_school is distinct from v_school
      or not app.has_permission('tahfiz.manage', v_school)) then
    raise exception 'FORBIDDEN_TAHFIZ_MANAGE';
  end if;
  if length(trim(coalesce(p_code, ''))) = 0
    or length(trim(coalesce(p_name, ''))) = 0
    or length(trim(coalesce(p_french_name, ''))) = 0 then
    raise exception 'TAHFIZ_LEVEL_FIELDS_REQUIRED';
  end if;
  if length(trim(p_code)) > 60 or length(trim(p_name)) > 160
    or length(trim(p_french_name)) > 160 then
    raise exception 'TAHFIZ_LEVEL_FIELDS_TOO_LONG';
  end if;
  if coalesce(p_sequence_no, -1) < 0 then
    raise exception 'TAHFIZ_LEVEL_ORDER_INVALID';
  end if;

  update public.tahfiz_levels
  set code = trim(p_code),
      name = trim(p_name),
      name_fr = trim(p_french_name),
      sequence_no = coalesce(p_sequence_no, 0),
      description = nullif(trim(p_description), ''),
      is_active = coalesce(p_is_active, true)
  where id = p_level_id and school_id = v_school;
end;
$$;

create or replace function public.delete_tahfiz_level(p_level_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
begin
  select school_id into v_school
  from public.tahfiz_levels
  where id = p_level_id;
  if v_school is null then
    raise exception 'TAHFIZ_LEVEL_NOT_FOUND';
  end if;
  if not app.is_super_admin()
    and not app.has_permission('tahfiz.manage', v_school) then
    raise exception 'FORBIDDEN_TAHFIZ_MANAGE';
  end if;

  delete from public.tahfiz_levels
  where id = p_level_id and school_id = v_school;
end;
$$;

create or replace function public.save_student_tahfiz_profile(
  p_student_id uuid,
  p_tahfiz_level_id uuid default null,
  p_teacher_id uuid default null,
  p_start_date date default null,
  p_status text default 'active',
  p_notes text default null,
  p_arabic_full_name text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
  v_profile_id uuid;
begin
  select s.school_id into v_school
  from public.students s
  where s.id = p_student_id;
  if v_school is null then
    raise exception 'STUDENT_NOT_FOUND';
  end if;
  if not (
    app.is_super_admin() or app.has_permission('tahfiz.manage', v_school)
  ) then
    raise exception 'FORBIDDEN_TAHFIZ_MANAGE';
  end if;
  if p_status is null or p_status not in ('active', 'paused', 'completed', 'inactive') then
    raise exception 'TAHFIZ_STATUS_INVALID';
  end if;
  if p_tahfiz_level_id is not null and not exists (
    select 1 from public.tahfiz_levels l
    where l.id = p_tahfiz_level_id and l.school_id = v_school
  ) then
    raise exception 'TAHFIZ_LEVEL_OUTSIDE_SCHOOL';
  end if;
  if p_teacher_id is not null and not exists (
    select 1 from public.employees e
    where e.id = p_teacher_id and e.school_id = v_school and e.status = 'active'
  ) then
    raise exception 'TAHFIZ_TEACHER_INVALID';
  end if;
  if p_notes is not null and length(p_notes) > 1200 then
    raise exception 'TAHFIZ_NOTES_TOO_LONG';
  end if;
  if p_arabic_full_name is not null and length(trim(p_arabic_full_name)) > 200 then
    raise exception 'TAHFIZ_ARABIC_NAME_TOO_LONG';
  end if;

  insert into public.student_tahfiz(
    school_id, student_id, tahfiz_level_id, assigned_teacher_id,
    start_date, status, notes, arabic_full_name
  )
  values (
    v_school, p_student_id, p_tahfiz_level_id, p_teacher_id,
    p_start_date, p_status, nullif(trim(p_notes), ''),
    nullif(trim(p_arabic_full_name), '')
  )
  on conflict (student_id) do update
  set tahfiz_level_id = excluded.tahfiz_level_id,
      assigned_teacher_id = excluded.assigned_teacher_id,
      start_date = excluded.start_date,
      status = excluded.status,
      notes = excluded.notes,
      arabic_full_name = excluded.arabic_full_name,
      updated_at = now()
  returning id into v_profile_id;

  return v_profile_id;
end;
$$;

create or replace function public.bulk_assign_specialized_students(
  p_module text,
  p_student_ids uuid[],
  p_level_id uuid default null,
  p_class_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
  v_class public.classes%rowtype;
  v_enrollment public.enrollments%rowtype;
  v_student_id uuid;
  v_student_count integer;
  v_class_count integer := 0;
  v_profile_count integer := 0;
  v_current_class_count integer;
  v_moving_count integer;
begin
  select u.school_id into v_school
  from public.users u
  where u.id = auth.uid() and u.status = 'active'::app.user_status;

  if p_module is null or p_module not in ('arabic', 'tahfiz') or v_school is null or not (
    app.is_super_admin() or app.has_permission(p_module || '.manage', v_school)
  ) then
    raise exception 'SPECIALIZED_BULK_ASSIGNMENT_FORBIDDEN';
  end if;
  if p_student_ids is null or cardinality(p_student_ids) = 0
    or cardinality(p_student_ids) > 100 or array_position(p_student_ids, null) is not null then
    raise exception 'SPECIALIZED_BULK_STUDENT_LIST_INVALID';
  end if;
  select count(distinct student_id) into v_student_count
  from unnest(p_student_ids) as selected(student_id);
  if v_student_count <> cardinality(p_student_ids) then
    raise exception 'SPECIALIZED_BULK_DUPLICATE_STUDENT';
  end if;
  if p_level_id is null and p_class_id is null then
    raise exception 'SPECIALIZED_BULK_TARGET_REQUIRED';
  end if;
  if exists (
    select 1
    from unnest(p_student_ids) as selected(student_id)
    where not exists (
      select 1 from public.students s
      where s.id = selected.student_id and s.school_id = v_school
    )
  ) then
    raise exception 'SPECIALIZED_BULK_STUDENT_OUTSIDE_SCHOOL';
  end if;

  if p_level_id is not null then
    if p_module = 'tahfiz' and not exists (
      select 1 from public.tahfiz_levels l
      where l.id = p_level_id and l.school_id = v_school and l.is_active
    ) then
      raise exception 'TAHFIZ_LEVEL_INVALID';
    elsif p_module = 'arabic' and not exists (
      select 1 from public.arabic_levels l
      where l.id = p_level_id and l.school_id = v_school and l.is_active
    ) then
      raise exception 'ARABIC_LEVEL_INVALID';
    end if;
  end if;

  if p_class_id is not null then
    if not app.is_super_admin()
      and not app.has_permission('enrollments.manage', v_school) then
      raise exception 'FORBIDDEN_ENROLLMENT_MANAGE';
    end if;

    select c.* into v_class
    from public.classes c
    join public.school_years sy on sy.id = c.school_year_id
    where c.id = p_class_id and c.school_id = v_school
      and c.is_active and sy.is_current
    for update of c;
    if not found then
      raise exception 'SPECIALIZED_BULK_CLASS_INVALID';
    end if;
    if v_class.education_stage is not null
      and not app.can_access_education_stage(v_school, v_class.education_stage) then
      raise exception 'FORBIDDEN_EDUCATION_STAGE';
    end if;
    if exists (
      select 1
      from unnest(p_student_ids) as selected(student_id)
      where not exists (
        select 1 from public.enrollments e
        where e.school_id = v_school and e.student_id = selected.student_id
          and e.school_year_id = v_class.school_year_id and e.status = 'enrolled'
      )
    ) then
      raise exception 'SPECIALIZED_BULK_STUDENTS_MUST_BE_ENROLLED';
    end if;

    if v_class.capacity is not null then
      select count(*) into v_current_class_count
      from public.enrollments e
      where e.school_id = v_school and e.school_year_id = v_class.school_year_id
        and e.class_id = v_class.id and e.status = 'enrolled';
      select count(*) into v_moving_count
      from public.enrollments e
      where e.school_id = v_school and e.school_year_id = v_class.school_year_id
        and e.student_id = any(p_student_ids) and e.class_id is distinct from v_class.id
        and e.status = 'enrolled';
      if v_current_class_count + v_moving_count > v_class.capacity then
        raise exception 'CLASS_CAPACITY_REACHED';
      end if;
    end if;
  end if;

  if p_level_id is not null then
    if p_module = 'tahfiz' then
      insert into public.student_tahfiz(school_id, student_id, tahfiz_level_id)
      select v_school, selected.student_id, p_level_id
      from unnest(p_student_ids) as selected(student_id)
      on conflict (student_id) do update
      set tahfiz_level_id = excluded.tahfiz_level_id, updated_at = now();
    else
      insert into public.student_arabic(school_id, student_id, arabic_level_id)
      select v_school, selected.student_id, p_level_id
      from unnest(p_student_ids) as selected(student_id)
      on conflict (student_id) do update
      set arabic_level_id = excluded.arabic_level_id, updated_at = now();
    end if;
    get diagnostics v_profile_count = row_count;
  end if;

  if p_class_id is not null then
    for v_student_id in
      select selected.student_id
      from unnest(p_student_ids) as selected(student_id)
      order by selected.student_id
    loop
      select e.* into v_enrollment
      from public.enrollments e
      where e.school_id = v_school and e.student_id = v_student_id
        and e.school_year_id = v_class.school_year_id and e.status = 'enrolled'
      for update;
      if not found then
        raise exception 'SPECIALIZED_BULK_STUDENTS_MUST_BE_ENROLLED';
      end if;
      if v_enrollment.class_id is distinct from v_class.id then
        insert into public.enrollment_history(
          enrollment_id, student_id, old_class_id, new_class_id,
          old_residence_type, new_residence_type, reason, changed_by
        )
        values (
          v_enrollment.id, v_student_id, v_enrollment.class_id, v_class.id,
          v_enrollment.residence_type, v_enrollment.residence_type,
          'Affectation groupée depuis le module ' || p_module, auth.uid()
        );
        update public.enrollments
        set class_id = v_class.id, updated_at = now()
        where id = v_enrollment.id;
        v_class_count := v_class_count + 1;
      end if;
    end loop;
  end if;

  return jsonb_build_object(
    'student_count', v_student_count,
    'profiles_assigned', v_profile_count,
    'class_assignments_changed', v_class_count
  );
end;
$$;

create or replace function public.get_specialized_form_options(p_module text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
  v_result jsonb;
  v_permission text;
begin
  v_permission := case p_module
    when 'arabic' then 'arabic.manage'
    when 'tahfiz' then 'tahfiz.manage'
    else null
  end;

  select u.school_id into v_school
  from public.users u
  where u.id = auth.uid();

  if v_permission is null or v_school is null or not (
    app.has_permission(v_permission, v_school) or app.is_super_admin()
  ) then
    raise exception 'Accès aux listes de formation spécialisée refusé';
  end if;

  select jsonb_build_object(
    'students', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'student_number', s.student_number,
        'first_name', s.first_name, 'last_name', s.last_name, 'gender', s.gender
      ) order by s.last_name, s.first_name)
      from public.students s where s.school_id = v_school
    ), '[]'::jsonb),
    'classes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'name', c.name, 'code', c.code, 'school_year_id', c.school_year_id,
        'capacity', c.capacity, 'education_stage', c.education_stage, 'school_year_name', sy.name
      ) order by c.name)
      from public.classes c
      join public.school_years sy on sy.id = c.school_year_id
      where c.school_id = v_school and c.is_active and sy.is_current
    ), '[]'::jsonb),
    'enrollments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'student_id', e.student_id, 'class_id', e.class_id, 'education_stage', e.education_stage
      ))
      from public.enrollments e
      join public.school_years sy on sy.id = e.school_year_id
      where e.school_id = v_school and sy.is_current and e.status = 'enrolled'
    ), '[]'::jsonb),
    'periods', coalesce((
      select jsonb_agg(jsonb_build_object('id', ap.id, 'name', ap.name, 'school_year_id', ap.school_year_id)
        order by ap.start_date, ap.sequence_no)
      from public.academic_periods ap
      join public.school_years sy on sy.id = ap.school_year_id
      where sy.school_id = v_school
    ), '[]'::jsonb),
    'subjects', case when p_module = 'arabic' then coalesce((
      select jsonb_agg(jsonb_build_object('id', sub.id, 'name', sub.name, 'code', sub.code, 'education_stage', sub.education_stage)
        order by sub.name)
      from public.subjects sub
      where sub.school_id = v_school and sub.domain = 'arabe' and sub.is_active
    ), '[]'::jsonb) else '[]'::jsonb end
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.create_tahfiz_level(text, text, text, integer, text) from public, anon;
revoke all on function public.update_tahfiz_level(uuid, text, text, text, integer, text, boolean) from public, anon;
revoke all on function public.delete_tahfiz_level(uuid) from public, anon;
revoke all on function public.save_student_tahfiz_profile(uuid, uuid, uuid, date, text, text, text) from public, anon;
revoke all on function public.bulk_assign_specialized_students(text, uuid[], uuid, uuid) from public, anon;
grant execute on function public.create_tahfiz_level(text, text, text, integer, text) to authenticated;
grant execute on function public.update_tahfiz_level(uuid, text, text, text, integer, text, boolean) to authenticated;
grant execute on function public.delete_tahfiz_level(uuid) to authenticated;
grant execute on function public.save_student_tahfiz_profile(uuid, uuid, uuid, date, text, text, text) to authenticated;
grant execute on function public.bulk_assign_specialized_students(text, uuid[], uuid, uuid) to authenticated;

commit;
