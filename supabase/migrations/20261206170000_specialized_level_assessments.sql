begin;

alter table public.tahfiz_levels
  add column if not exists name_fr text;

update public.tahfiz_levels
set name_fr = name
where name_fr is null;

alter table public.arabic_class_assessments
  alter column class_id drop not null,
  add column arabic_level_id uuid references public.arabic_levels(id) on delete restrict,
  add constraint arabic_class_assessments_class_or_level_ck
    check (
      (class_id is not null and arabic_level_id is null)
      or (class_id is null and arabic_level_id is not null)
    );

create index arabic_class_assessments_level_date_idx
  on public.arabic_class_assessments(school_id, arabic_level_id, evaluation_date desc);

alter table public.tahfiz_class_assessments
  alter column class_id drop not null,
  add column tahfiz_level_id uuid references public.tahfiz_levels(id) on delete restrict,
  add constraint tahfiz_class_assessments_class_or_level_ck
    check (
      (class_id is not null and tahfiz_level_id is null)
      or (class_id is null and tahfiz_level_id is not null)
    );

create index tahfiz_class_assessments_level_date_idx
  on public.tahfiz_class_assessments(school_id, tahfiz_level_id, evaluation_date desc);

create or replace function public.get_arabic_level_assessment_form_options()
returns jsonb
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
    raise exception 'Accès au formulaire d’évaluation Arabe refusé';
  end if;

  return jsonb_build_object(
    'years', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', sy.id, 'name', sy.name, 'is_current', sy.is_current
      ) order by sy.start_date desc)
      from public.school_years sy
      where sy.school_id = v_school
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
        and app.can_access_education_stage(v_school, l.education_stage)
    ), '[]'::jsonb),
    'subjects', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'name', s.name, 'code', s.code, 'education_stage', s.education_stage
      ) order by s.name)
      from public.subjects s
      where s.school_id = v_school and s.domain = 'arabe' and s.is_active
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
    'responsibilities', coalesce((
      select jsonb_agg(distinct jsonb_build_object(
        'level_id', p.arabic_level_id, 'teacher_id', p.assigned_teacher_id
      ))
      from public.student_arabic p
      join public.arabic_levels l on l.id = p.arabic_level_id
      join public.employees e on e.id = p.assigned_teacher_id
      join public.teacher_profiles tp on tp.employee_id = e.id
      where p.school_id = v_school
        and p.status in ('active', 'paused', 'completed')
        and e.school_id = v_school and e.status = 'active'
        and l.is_active
        and app.can_access_education_stage(v_school, l.education_stage)
    ), '[]'::jsonb),
    'types', coalesce((
      select jsonb_agg(jsonb_build_object('id', at.id, 'name', at.name) order by at.name)
      from public.assessment_types at
      where at.school_id = v_school and at.is_active
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.get_tahfiz_level_assessment_form_options()
returns jsonb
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
    app.has_permission('tahfiz.manage', v_school) or app.is_super_admin()
  ) then
    raise exception 'Accès au formulaire d’évaluation Tahfiz refusé';
  end if;

  return jsonb_build_object(
    'years', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', sy.id, 'name', sy.name, 'is_current', sy.is_current
      ) order by sy.start_date desc)
      from public.school_years sy
      where sy.school_id = v_school
    ), '[]'::jsonb),
    'periods', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', ap.id, 'name', ap.name, 'school_year_id', ap.school_year_id,
        'is_closed', ap.is_closed
      ) order by ap.sequence_no)
      from public.academic_periods ap
      join public.school_years sy on sy.id = ap.school_year_id
      where sy.school_id = v_school
    ), '[]'::jsonb),
    'levels', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', l.id, 'name', l.name, 'name_fr', l.name_fr, 'code', l.code
      ) order by l.sequence_no, l.name)
      from public.tahfiz_levels l
      where l.school_id = v_school and l.is_active
        and app.can_access_education_stage(v_school, l.education_stage)
    ), '[]'::jsonb),
    'surahs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', q.id, 'name_fr', q.name_fr, 'name_ar', q.name_ar
      ) order by q.surah_number)
      from public.quran_surahs q
    ), '[]'::jsonb),
    'teachers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id, 'first_name', e.first_name, 'last_name', e.last_name
      ) order by e.last_name, e.first_name)
      from public.employees e
      where e.school_id = v_school and e.status = 'active'
    ), '[]'::jsonb),
    'responsibilities', coalesce((
      select jsonb_agg(distinct jsonb_build_object(
        'level_id', p.tahfiz_level_id, 'teacher_id', p.assigned_teacher_id
      ))
      from public.student_tahfiz p
      join public.tahfiz_levels l on l.id = p.tahfiz_level_id
      join public.employees e on e.id = p.assigned_teacher_id
      where p.school_id = v_school
        and p.status in ('active', 'paused', 'completed')
        and e.school_id = v_school and e.status = 'active'
        and l.is_active
        and app.can_access_education_stage(v_school, l.education_stage)
    ), '[]'::jsonb),
    'types', coalesce((
      select jsonb_agg(jsonb_build_object('id', at.id, 'name', at.name) order by at.name)
      from public.assessment_types at
      where at.school_id = v_school and at.is_active
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.get_arabic_class_assessments()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
  v_result jsonb;
begin
  select u.school_id into v_school
  from public.users u
  where u.id = auth.uid() and u.status = 'active'::app.user_status;

  if v_school is null or not (
    app.has_permission('arabic.view', v_school)
    or app.has_permission('arabic.manage', v_school)
    or app.is_super_admin()
  ) then
    raise exception 'Accès aux évaluations Arabe refusé';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id,
    'evaluation_date', a.evaluation_date,
    'max_score', a.max_score,
    'is_published', a.is_published,
    'grade_count', (select count(*) from public.arabic_evaluations ae
      where ae.class_assessment_id = a.id and ae.score is not null),
    'school_years', jsonb_build_object('name', sy.name),
    'academic_periods', jsonb_build_object('name', ap.name),
    'classes', case
      when l.id is not null then jsonb_build_object(
        'name', case when nullif(l.name_fr, '') is null then l.name else l.name_fr || ' / ' || l.name end,
        'code', l.code
      )
      else jsonb_build_object('name', c.name, 'code', c.code)
    end,
    'arabic_levels', case when l.id is null then null else jsonb_build_object(
      'name', l.name, 'name_fr', l.name_fr, 'code', l.code
    ) end,
    'subjects', jsonb_build_object('name', s.name, 'code', s.code),
    'employees', jsonb_build_object('first_name', e.first_name, 'last_name', e.last_name),
    'assessment_types', jsonb_build_object('name', at.name)
  ) order by a.evaluation_date desc), '[]'::jsonb)
  into v_result
  from public.arabic_class_assessments a
  join public.school_years sy on sy.id = a.school_year_id
  join public.academic_periods ap on ap.id = a.period_id
  left join public.classes c on c.id = a.class_id
  left join public.arabic_levels l on l.id = a.arabic_level_id
  join public.subjects s on s.id = a.subject_id
  join public.employees e on e.id = a.teacher_id
  join public.assessment_types at on at.id = a.assessment_type_id
  where a.school_id = v_school;

  return v_result;
end;
$$;

create or replace function public.get_tahfiz_class_assessments()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
  v_result jsonb;
begin
  select u.school_id into v_school
  from public.users u
  where u.id = auth.uid() and u.status = 'active'::app.user_status;

  if v_school is null or not (
    app.has_permission('tahfiz.view', v_school)
    or app.has_permission('tahfiz.manage', v_school)
    or app.is_super_admin()
  ) then
    raise exception 'Accès aux évaluations Tahfiz refusé';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id,
    'evaluation_date', a.evaluation_date,
    'max_score', a.max_score,
    'is_published', a.is_published,
    'grade_count', (select count(*) from public.tahfiz_sessions ts
      where ts.class_assessment_id = a.id and ts.score is not null),
    'school_years', jsonb_build_object('name', sy.name),
    'academic_periods', jsonb_build_object('name', ap.name),
    'classes', case
      when l.id is not null then jsonb_build_object(
        'name', case when nullif(l.name_fr, '') is null then l.name else l.name_fr || ' / ' || l.name end,
        'code', l.code
      )
      else jsonb_build_object('name', c.name, 'code', c.code)
    end,
    'tahfiz_levels', case when l.id is null then null else jsonb_build_object(
      'name', l.name, 'name_fr', l.name_fr, 'code', l.code
    ) end,
    'quran_surahs', jsonb_build_object('name_fr', q.name_fr, 'name_ar', q.name_ar),
    'employees', jsonb_build_object('first_name', e.first_name, 'last_name', e.last_name),
    'assessment_types', jsonb_build_object('name', at.name)
  ) order by a.evaluation_date desc), '[]'::jsonb)
  into v_result
  from public.tahfiz_class_assessments a
  join public.school_years sy on sy.id = a.school_year_id
  join public.academic_periods ap on ap.id = a.period_id
  left join public.classes c on c.id = a.class_id
  left join public.tahfiz_levels l on l.id = a.tahfiz_level_id
  join public.quran_surahs q on q.id = a.surah_id
  join public.employees e on e.id = a.teacher_id
  join public.assessment_types at on at.id = a.assessment_type_id
  where a.school_id = v_school;

  return v_result;
end;
$$;

create or replace function public.create_arabic_level_assessment(
  p_school_year_id uuid,
  p_period_id uuid,
  p_level_id uuid,
  p_subject_id uuid,
  p_teacher_id uuid,
  p_assessment_type_id uuid,
  p_evaluation_date date,
  p_max_score numeric
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
  v_year public.school_years%rowtype;
  v_period public.academic_periods%rowtype;
  v_level public.arabic_levels%rowtype;
  v_subject public.subjects%rowtype;
  v_teacher public.employees%rowtype;
  v_type public.assessment_types%rowtype;
  v_id uuid;
begin
  select u.school_id into v_school
  from public.users u
  where u.id = auth.uid() and u.status = 'active'::app.user_status;

  if v_school is null or not (
    app.has_permission('arabic.manage', v_school) or app.is_super_admin()
  ) then
    raise exception 'Accès à la création des évaluations Arabe refusé';
  end if;

  select * into v_year from public.school_years where id = p_school_year_id;
  if not found or v_year.school_id <> v_school then raise exception 'Année scolaire invalide'; end if;

  select * into v_period from public.academic_periods where id = p_period_id;
  if not found or v_period.school_year_id <> v_year.id then raise exception 'Période et année scolaire incompatibles'; end if;
  if v_period.is_closed then raise exception 'La période choisie est clôturée'; end if;
  if p_evaluation_date < v_period.start_date or p_evaluation_date > v_period.end_date then
    raise exception 'La date doit être comprise dans la période choisie';
  end if;

  select * into v_level from public.arabic_levels where id = p_level_id;
  if not found or v_level.school_id <> v_school or not v_level.is_active
    or not app.can_access_education_stage(v_school, v_level.education_stage) then
    raise exception 'Niveau Arabe invalide ou hors du cycle autorisé';
  end if;

  select * into v_subject from public.subjects where id = p_subject_id;
  if not found or v_subject.school_id <> v_school or v_subject.domain <> 'arabe' or not v_subject.is_active
    or (v_subject.education_stage is not null and v_level.education_stage is not null
      and v_subject.education_stage <> v_level.education_stage) then
    raise exception 'La matière choisie ne fait pas partie des matières Arabe actives pour ce niveau';
  end if;

  select e.* into v_teacher from public.employees e
  join public.teacher_profiles tp on tp.employee_id = e.id
  where e.id = p_teacher_id and e.school_id = v_school and e.status = 'active';
  if not found or not exists (
    select 1 from public.student_arabic p
    where p.school_id = v_school and p.arabic_level_id = v_level.id
      and p.assigned_teacher_id = v_teacher.id
      and p.status in ('active', 'paused', 'completed')
  ) then
    raise exception 'L’enseignant doit être actif et responsable d’élèves de ce niveau Arabe';
  end if;

  select * into v_type from public.assessment_types where id = p_assessment_type_id;
  if not found or v_type.school_id <> v_school or not v_type.is_active then
    raise exception 'Type d’évaluation invalide ou inactif';
  end if;
  if p_max_score is null or p_max_score <= 0 then raise exception 'Barème maximum invalide'; end if;

  if not exists (
    select 1 from public.student_arabic p
    join public.students st on st.id = p.student_id and st.school_id = v_school
    where p.school_id = v_school and p.arabic_level_id = v_level.id
      and p.status in ('active', 'paused', 'completed')
      and app.can_access_student(st.id)
  ) then
    raise exception 'Aucun élève actif n’est affecté à ce niveau Arabe';
  end if;

  insert into public.arabic_class_assessments(
    school_id, school_year_id, period_id, class_id, arabic_level_id,
    subject_id, teacher_id, assessment_type_id, evaluation_date, max_score, created_by
  ) values (
    v_school, v_year.id, v_period.id, null, v_level.id,
    v_subject.id, v_teacher.id, v_type.id, p_evaluation_date, p_max_score, auth.uid()
  ) returning id into v_id;

  insert into public.arabic_evaluations(
    school_id, student_id, period_id, evaluation_date, title, skill_area,
    evaluator_id, class_assessment_id
  )
  select v_school, p.student_id, v_period.id, p_evaluation_date, v_type.name,
    v_subject.name, v_teacher.id, v_id
  from public.student_arabic p
  join public.students st on st.id = p.student_id and st.school_id = v_school
  where p.school_id = v_school and p.arabic_level_id = v_level.id
    and p.status in ('active', 'paused', 'completed')
    and app.can_access_student(st.id);

  return v_id;
end;
$$;

create or replace function public.create_tahfiz_level_assessment(
  p_school_year_id uuid,
  p_period_id uuid,
  p_level_id uuid,
  p_surah_id smallint,
  p_teacher_id uuid,
  p_assessment_type_id uuid,
  p_evaluation_date date,
  p_max_score numeric
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
  v_year public.school_years%rowtype;
  v_period public.academic_periods%rowtype;
  v_level public.tahfiz_levels%rowtype;
  v_teacher public.employees%rowtype;
  v_type public.assessment_types%rowtype;
  v_id uuid;
begin
  select u.school_id into v_school
  from public.users u
  where u.id = auth.uid() and u.status = 'active'::app.user_status;

  if v_school is null or not (
    app.has_permission('tahfiz.manage', v_school) or app.is_super_admin()
  ) then
    raise exception 'Accès à la création des évaluations Tahfiz refusé';
  end if;

  select * into v_year from public.school_years where id = p_school_year_id;
  if not found or v_year.school_id <> v_school then raise exception 'Année scolaire invalide'; end if;

  select * into v_period from public.academic_periods where id = p_period_id;
  if not found or v_period.school_year_id <> v_year.id then raise exception 'Période et année scolaire incompatibles'; end if;
  if v_period.is_closed then raise exception 'La période choisie est clôturée'; end if;
  if p_evaluation_date < v_period.start_date or p_evaluation_date > v_period.end_date then
    raise exception 'La date doit être comprise dans la période choisie';
  end if;

  select * into v_level from public.tahfiz_levels where id = p_level_id;
  if not found or v_level.school_id <> v_school or not v_level.is_active
    or not app.can_access_education_stage(v_school, v_level.education_stage) then
    raise exception 'Niveau Tahfiz invalide ou hors du cycle autorisé';
  end if;
  if not exists (select 1 from public.quran_surahs where id = p_surah_id) then
    raise exception 'Sourate invalide';
  end if;

  select * into v_teacher from public.employees
  where id = p_teacher_id and school_id = v_school and status = 'active';
  if not found or not exists (
    select 1 from public.student_tahfiz p
    where p.school_id = v_school and p.tahfiz_level_id = v_level.id
      and p.assigned_teacher_id = v_teacher.id
      and p.status in ('active', 'paused', 'completed')
  ) then
    raise exception 'L’enseignant doit être actif et responsable d’élèves de ce niveau Tahfiz';
  end if;

  select * into v_type from public.assessment_types where id = p_assessment_type_id;
  if not found or v_type.school_id <> v_school or not v_type.is_active then
    raise exception 'Type d’évaluation invalide ou inactif';
  end if;
  if p_max_score is null or p_max_score <= 0 then raise exception 'Barème maximum invalide'; end if;

  if not exists (
    select 1 from public.student_tahfiz p
    join public.students st on st.id = p.student_id and st.school_id = v_school
    where p.school_id = v_school and p.tahfiz_level_id = v_level.id
      and p.status in ('active', 'paused', 'completed')
      and app.can_access_student(st.id)
  ) then
    raise exception 'Aucun élève actif n’est affecté à ce niveau Tahfiz';
  end if;

  insert into public.tahfiz_class_assessments(
    school_id, school_year_id, period_id, class_id, tahfiz_level_id,
    surah_id, teacher_id, assessment_type_id, evaluation_date, max_score, created_by
  ) values (
    v_school, v_year.id, v_period.id, null, v_level.id,
    p_surah_id, v_teacher.id, v_type.id, p_evaluation_date, p_max_score, auth.uid()
  ) returning id into v_id;

  insert into public.tahfiz_sessions(
    school_id, student_id, session_date, session_type, surah_id, score,
    teacher_id, attendance_status, is_published, class_assessment_id, max_score
  )
  select v_school, p.student_id, p_evaluation_date, 'evaluation', p_surah_id,
    null, v_teacher.id, 'present', false, v_id, p_max_score
  from public.student_tahfiz p
  join public.students st on st.id = p.student_id and st.school_id = v_school
  where p.school_id = v_school and p.tahfiz_level_id = v_level.id
    and p.status in ('active', 'paused', 'completed')
    and app.can_access_student(st.id);

  return v_id;
end;
$$;

create or replace function public.get_arabic_class_assessment_grade_sheet(p_assessment_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ass public.arabic_class_assessments%rowtype;
  v_result jsonb;
begin
  select * into v_ass from public.arabic_class_assessments where id = p_assessment_id;
  if not found or not (
    app.is_super_admin() or app.has_permission('arabic.manage', v_ass.school_id)
  ) then
    raise exception 'Évaluation Arabe introuvable ou accès refusé';
  end if;

  select jsonb_build_object(
    'assessment', jsonb_build_object(
      'id', a.id, 'evaluation_date', a.evaluation_date, 'max_score', a.max_score,
      'is_published', a.is_published, 'school_year_id', a.school_year_id,
      'title', at.name, 'grade_count', (select count(*) from public.arabic_evaluations ae
        where ae.class_assessment_id = a.id and ae.score is not null),
      'school_years', jsonb_build_object('name', sy.name),
      'academic_periods', jsonb_build_object('name', ap.name, 'is_closed', ap.is_closed),
      'classes', case
        when l.id is not null then jsonb_build_object(
          'name', case when nullif(l.name_fr, '') is null then l.name else l.name_fr || ' / ' || l.name end,
          'code', l.code
        )
        else jsonb_build_object('name', c.name, 'code', c.code)
      end,
      'subjects', jsonb_build_object('name', s.name, 'code', s.code),
      'employees', jsonb_build_object('first_name', e.first_name, 'last_name', e.last_name),
      'assessment_types', jsonb_build_object('name', at.name)
    ),
    'students', coalesce((
      select jsonb_agg(jsonb_build_object(
        'student_id', ae.student_id,
        'students', jsonb_build_object(
          'first_name', st.first_name, 'last_name', st.last_name,
          'student_number', st.student_number
        ),
        'grade', jsonb_build_object('score', ae.score, 'observation', ae.observation)
      ) order by st.last_name, st.first_name)
      from public.arabic_evaluations ae
      join public.students st on st.id = ae.student_id
      where ae.class_assessment_id = a.id
    ), '[]'::jsonb)
  ) into v_result
  from public.arabic_class_assessments a
  join public.school_years sy on sy.id = a.school_year_id
  join public.academic_periods ap on ap.id = a.period_id
  left join public.classes c on c.id = a.class_id
  left join public.arabic_levels l on l.id = a.arabic_level_id
  join public.subjects s on s.id = a.subject_id
  join public.employees e on e.id = a.teacher_id
  join public.assessment_types at on at.id = a.assessment_type_id
  where a.id = v_ass.id;

  return v_result;
end;
$$;

create or replace function public.get_tahfiz_class_assessment_grade_sheet(p_assessment_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ass public.tahfiz_class_assessments%rowtype;
  v_result jsonb;
begin
  select * into v_ass from public.tahfiz_class_assessments where id = p_assessment_id;
  if not found or not (
    app.is_super_admin() or app.has_permission('tahfiz.manage', v_ass.school_id)
  ) then
    raise exception 'Évaluation Tahfiz introuvable ou accès refusé';
  end if;

  select jsonb_build_object(
    'assessment', jsonb_build_object(
      'id', a.id, 'evaluation_date', a.evaluation_date, 'max_score', a.max_score,
      'is_published', a.is_published, 'school_year_id', a.school_year_id,
      'grade_count', (select count(*) from public.tahfiz_sessions ts
        where ts.class_assessment_id = a.id and ts.score is not null),
      'school_years', jsonb_build_object('name', sy.name),
      'academic_periods', jsonb_build_object('name', ap.name, 'is_closed', ap.is_closed),
      'classes', case
        when l.id is not null then jsonb_build_object(
          'name', case when nullif(l.name_fr, '') is null then l.name else l.name_fr || ' / ' || l.name end,
          'code', l.code
        )
        else jsonb_build_object('name', c.name, 'code', c.code)
      end,
      'quran_surahs', jsonb_build_object('name_fr', q.name_fr, 'name_ar', q.name_ar),
      'employees', jsonb_build_object('first_name', e.first_name, 'last_name', e.last_name),
      'assessment_types', jsonb_build_object('name', at.name)
    ),
    'students', coalesce((
      select jsonb_agg(jsonb_build_object(
        'student_id', ts.student_id,
        'students', jsonb_build_object(
          'first_name', st.first_name, 'last_name', st.last_name,
          'student_number', st.student_number
        ),
        'grade', jsonb_build_object('score', ts.score, 'observation', ts.observation)
      ) order by st.last_name, st.first_name)
      from public.tahfiz_sessions ts
      join public.students st on st.id = ts.student_id
      where ts.class_assessment_id = a.id
    ), '[]'::jsonb)
  ) into v_result
  from public.tahfiz_class_assessments a
  join public.school_years sy on sy.id = a.school_year_id
  join public.academic_periods ap on ap.id = a.period_id
  left join public.classes c on c.id = a.class_id
  left join public.tahfiz_levels l on l.id = a.tahfiz_level_id
  join public.quran_surahs q on q.id = a.surah_id
  join public.employees e on e.id = a.teacher_id
  join public.assessment_types at on at.id = a.assessment_type_id
  where a.id = v_ass.id;

  return v_result;
end;
$$;

revoke all on function public.get_arabic_level_assessment_form_options() from public, anon;
revoke all on function public.get_tahfiz_level_assessment_form_options() from public, anon;
revoke all on function public.create_arabic_level_assessment(uuid,uuid,uuid,uuid,uuid,uuid,date,numeric) from public, anon;
revoke all on function public.create_tahfiz_level_assessment(uuid,uuid,uuid,smallint,uuid,uuid,date,numeric) from public, anon;
revoke execute on function public.create_arabic_class_assessment(uuid,uuid,uuid,uuid,uuid,uuid,date,numeric) from authenticated;
revoke execute on function public.create_tahfiz_class_assessment(uuid,uuid,uuid,smallint,uuid,uuid,date,numeric) from authenticated;

grant execute on function public.get_arabic_level_assessment_form_options() to authenticated;
grant execute on function public.get_tahfiz_level_assessment_form_options() to authenticated;
grant execute on function public.create_arabic_level_assessment(uuid,uuid,uuid,uuid,uuid,uuid,date,numeric) to authenticated;
grant execute on function public.create_tahfiz_level_assessment(uuid,uuid,uuid,smallint,uuid,uuid,date,numeric) to authenticated;

notify pgrst, 'reload schema';
commit;
