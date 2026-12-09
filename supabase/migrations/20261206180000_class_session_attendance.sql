begin;

create or replace function public.record_arabic_class_session(
  p_level_id uuid,
  p_session_date date,
  p_activity_type text,
  p_topic text,
  p_teacher_id uuid,
  p_is_published boolean,
  p_students jsonb
) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
  v_education_stage text;
  v_expected_count integer;
  v_item jsonb;
  v_student_id uuid;
  v_attendance_status app.attendance_status;
  v_count integer := 0;
begin
  select school_id, education_stage
    into v_school, v_education_stage
    from public.arabic_levels
   where id = p_level_id and is_active;

  if v_school is null then raise exception 'Classe Arabe introuvable ou inactive'; end if;
  if not (app.has_permission('arabic.manage', v_school) or app.is_super_admin()) then
    raise exception 'Accès Arabe refusé';
  end if;
  if v_education_stage is not null
     and not app.is_super_admin()
     and not app.can_access_education_stage(v_school, v_education_stage) then
    raise exception 'Accès à ce cycle Arabe refusé';
  end if;
  if p_students is null or jsonb_typeof(p_students) <> 'array' or jsonb_array_length(p_students) = 0 then
    raise exception 'La liste des élèves Arabe est vide';
  end if;
  if p_activity_type is null or length(btrim(p_activity_type)) = 0 or length(p_activity_type) > 120 then
    raise exception 'Matière Arabe invalide';
  end if;

  select count(*) into v_expected_count
    from public.student_arabic sa
    join public.students s on s.id = sa.student_id
   where sa.school_id = v_school
     and sa.arabic_level_id = p_level_id
     and sa.status in ('active', 'paused', 'completed')
     and s.status = 'active'
     and app.can_access_student(sa.student_id);

  if v_expected_count = 0 or jsonb_array_length(p_students) <> v_expected_count then
    raise exception 'La liste des présences Arabe ne correspond pas à la classe sélectionnée';
  end if;
  if exists (
    select 1
      from jsonb_array_elements(p_students) as submitted(value)
     group by submitted.value ->> 'student_id'
    having count(*) > 1
  ) then
    raise exception 'Un élève Arabe apparaît plusieurs fois dans la liste';
  end if;

  for v_item in select value from jsonb_array_elements(p_students)
  loop
    if jsonb_typeof(v_item) <> 'object'
       or v_item ->> 'student_id' is null
       or coalesce(v_item ->> 'attendance_status', '') not in ('present', 'absent', 'late', 'excused') then
      raise exception 'Présence Arabe invalide';
    end if;

    v_student_id := (v_item ->> 'student_id')::uuid;
    v_attendance_status := (v_item ->> 'attendance_status')::app.attendance_status;

    if not exists (
      select 1
        from public.student_arabic sa
        join public.students s on s.id = sa.student_id
       where sa.school_id = v_school
         and sa.student_id = v_student_id
         and sa.arabic_level_id = p_level_id
         and sa.status in ('active', 'paused', 'completed')
         and s.status = 'active'
         and app.can_access_student(sa.student_id)
    ) then
      raise exception 'Un élève ne fait pas partie de cette classe Arabe ou son accès est refusé';
    end if;

    perform public.record_arabic_session(
      v_student_id,
      p_session_date,
      p_activity_type,
      p_topic,
      nullif(v_item ->> 'score', '')::numeric,
      nullif(v_item ->> 'observation', ''),
      p_teacher_id,
      v_attendance_status,
      null,
      p_is_published
    );
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

create or replace function public.record_tahfiz_class_session(
  p_level_id uuid,
  p_session_date date,
  p_session_type text,
  p_surah_id smallint,
  p_from_verse smallint,
  p_to_verse smallint,
  p_teacher_id uuid,
  p_is_published boolean,
  p_students jsonb
) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
  v_expected_count integer;
  v_item jsonb;
  v_student_id uuid;
  v_attendance_status app.attendance_status;
  v_count integer := 0;
begin
  select school_id into v_school
    from public.tahfiz_levels
   where id = p_level_id and is_active;

  if v_school is null then raise exception 'Niveau Tahfiz introuvable ou inactif'; end if;
  if not (app.has_permission('tahfiz.manage', v_school) or app.is_super_admin()) then
    raise exception 'Accès Tahfiz refusé';
  end if;
  if p_students is null or jsonb_typeof(p_students) <> 'array' or jsonb_array_length(p_students) = 0 then
    raise exception 'La liste des élèves Tahfiz est vide';
  end if;

  select count(*) into v_expected_count
    from public.student_tahfiz st
    join public.students s on s.id = st.student_id
   where st.school_id = v_school
     and st.tahfiz_level_id = p_level_id
     and st.status in ('active', 'paused', 'completed')
     and s.status = 'active'
     and app.can_access_student(st.student_id);

  if v_expected_count = 0 or jsonb_array_length(p_students) <> v_expected_count then
    raise exception 'La liste des présences Tahfiz ne correspond pas au niveau sélectionné';
  end if;
  if exists (
    select 1
      from jsonb_array_elements(p_students) as submitted(value)
     group by submitted.value ->> 'student_id'
    having count(*) > 1
  ) then
    raise exception 'Un élève Tahfiz apparaît plusieurs fois dans la liste';
  end if;

  for v_item in select value from jsonb_array_elements(p_students)
  loop
    if jsonb_typeof(v_item) <> 'object'
       or v_item ->> 'student_id' is null
       or coalesce(v_item ->> 'attendance_status', '') not in ('present', 'absent', 'late', 'excused') then
      raise exception 'Présence Tahfiz invalide';
    end if;

    v_student_id := (v_item ->> 'student_id')::uuid;
    v_attendance_status := (v_item ->> 'attendance_status')::app.attendance_status;

    if not exists (
      select 1
        from public.student_tahfiz st
        join public.students s on s.id = st.student_id
       where st.school_id = v_school
         and st.student_id = v_student_id
         and st.tahfiz_level_id = p_level_id
         and st.status in ('active', 'paused', 'completed')
         and s.status = 'active'
         and app.can_access_student(st.student_id)
    ) then
      raise exception 'Un élève ne fait pas partie de ce niveau Tahfiz ou son accès est refusé';
    end if;

    perform public.record_tahfiz_session(
      v_student_id,
      p_session_date,
      p_session_type,
      p_surah_id,
      p_from_verse,
      p_to_verse,
      nullif(v_item ->> 'score', '')::numeric,
      nullif(v_item ->> 'observation', ''),
      p_teacher_id,
      v_attendance_status,
      null,
      p_is_published
    );
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

create or replace function public.record_wushu_class_attendance(
  p_session_id uuid,
  p_attendance jsonb
) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
  v_group_id uuid;
  v_education_stage text;
  v_expected_count integer;
  v_item jsonb;
  v_student_id uuid;
  v_status app.attendance_status;
  v_count integer := 0;
begin
  select ws.school_id, ws.group_id, g.education_stage
    into v_school, v_group_id, v_education_stage
    from public.wushu_sessions ws
    join public.wushu_groups g on g.id = ws.group_id and g.school_id = ws.school_id
   where ws.id = p_session_id;

  if v_school is null then raise exception 'Séance Wushu introuvable'; end if;
  if not (app.has_permission('wushu.manage', v_school) or app.is_super_admin()) then
    raise exception 'Permission Wushu insuffisante';
  end if;
  if v_education_stage is not null
     and not app.is_super_admin()
     and not app.can_access_education_stage(v_school, v_education_stage) then
    raise exception 'Accès à ce cycle Wushu refusé';
  end if;
  if p_attendance is null or jsonb_typeof(p_attendance) <> 'array' or jsonb_array_length(p_attendance) = 0 then
    raise exception 'La liste des présences Wushu est vide';
  end if;

  select count(*) into v_expected_count
    from public.student_wushu sw
    join public.students s on s.id = sw.student_id
   where sw.school_id = v_school
     and sw.group_id = v_group_id
     and sw.status in ('active', 'completed')
     and s.status = 'active';

  if v_expected_count = 0 or jsonb_array_length(p_attendance) <> v_expected_count then
    raise exception 'La liste des présences ne correspond pas au groupe Wushu sélectionné';
  end if;
  if exists (
    select 1
      from jsonb_array_elements(p_attendance) as submitted(value)
     group by submitted.value ->> 'student_id'
    having count(*) > 1
  ) then
    raise exception 'Un élève Wushu apparaît plusieurs fois dans la liste';
  end if;

  for v_item in select value from jsonb_array_elements(p_attendance)
  loop
    if jsonb_typeof(v_item) <> 'object'
       or v_item ->> 'student_id' is null
       or coalesce(v_item ->> 'status', '') not in ('present', 'absent', 'late', 'excused') then
      raise exception 'Présence Wushu invalide';
    end if;

    v_student_id := (v_item ->> 'student_id')::uuid;
    v_status := (v_item ->> 'status')::app.attendance_status;

    if not exists (
      select 1
        from public.student_wushu sw
        join public.students s on s.id = sw.student_id
       where sw.school_id = v_school
         and sw.group_id = v_group_id
         and sw.student_id = v_student_id
         and sw.status in ('active', 'completed')
         and s.status = 'active'
    ) then
      raise exception 'Un élève ne fait pas partie de ce groupe Wushu';
    end if;

    perform public.record_wushu_attendance(p_session_id, v_student_id, v_status);
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

revoke all on function public.record_arabic_class_session(uuid, date, text, text, uuid, boolean, jsonb) from public, anon;
revoke all on function public.record_tahfiz_class_session(uuid, date, text, smallint, smallint, smallint, uuid, boolean, jsonb) from public, anon;
revoke all on function public.record_wushu_class_attendance(uuid, jsonb) from public, anon;
grant execute on function public.record_arabic_class_session(uuid, date, text, text, uuid, boolean, jsonb) to authenticated;
grant execute on function public.record_tahfiz_class_session(uuid, date, text, smallint, smallint, smallint, uuid, boolean, jsonb) to authenticated;
grant execute on function public.record_wushu_class_attendance(uuid, jsonb) to authenticated;

commit;
