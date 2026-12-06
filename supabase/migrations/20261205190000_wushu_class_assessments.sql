begin;

create table public.wushu_class_assessments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  school_year_id uuid not null references public.school_years(id) on delete restrict,
  period_id uuid not null references public.academic_periods(id) on delete restrict,
  group_id uuid not null references public.wushu_groups(id) on delete restrict,
  skill_area text not null check (length(btrim(skill_area)) between 1 and 160),
  teacher_id uuid not null references public.employees(id) on delete restrict,
  assessment_type_id uuid not null references public.assessment_types(id) on delete restrict,
  evaluation_date date not null,
  max_score numeric(8,2) not null check (max_score > 0),
  is_published boolean not null default false,
  published_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index wushu_class_assessments_school_date_idx
  on public.wushu_class_assessments(school_id, evaluation_date desc);

alter table public.wushu_class_assessments enable row level security;
revoke all on public.wushu_class_assessments from public, anon, authenticated;
grant select on public.wushu_class_assessments to authenticated;

create policy wushu_class_assessments_view
  on public.wushu_class_assessments for select to authenticated
  using (
    app.has_permission('wushu.view', school_id)
    or app.has_permission('wushu.manage', school_id)
    or app.is_super_admin()
  );

create policy wushu_class_assessments_manage
  on public.wushu_class_assessments for all to authenticated
  using (app.has_permission('wushu.manage', school_id) or app.is_super_admin())
  with check (app.has_permission('wushu.manage', school_id) or app.is_super_admin());

alter table public.wushu_evaluations
  add column class_assessment_id uuid
  references public.wushu_class_assessments(id) on delete cascade;

create unique index wushu_evaluations_class_assessment_student_idx
  on public.wushu_evaluations(class_assessment_id, student_id)
  where class_assessment_id is not null;

create or replace function public.get_wushu_class_assessment_form_options()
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
    app.has_permission('wushu.manage', v_school) or app.is_super_admin()
  ) then
    raise exception 'Accès au formulaire d’évaluation Wushu refusé';
  end if;

  return jsonb_build_object(
    'years', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', sy.id, 'name', sy.name, 'is_current', sy.is_current
      ) order by sy.is_current desc, sy.name desc)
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
    'groups', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', g.id, 'name', g.name, 'level', g.level,
        'teacher_id', e.id, 'teacher_first_name', e.first_name,
        'teacher_last_name', e.last_name
      ) order by g.name)
      from public.wushu_groups g
      left join public.employees e
        on e.id = g.coach_employee_id and e.school_id = v_school and e.status = 'active'
      where g.school_id = v_school and g.is_active
        and g.education_stage is not null
        and app.can_access_education_stage(v_school, g.education_stage)
    ), '[]'::jsonb),
    'types', coalesce((
      select jsonb_agg(jsonb_build_object('id', at.id, 'name', at.name) order by at.name)
      from public.assessment_types at
      where at.school_id = v_school and at.is_active
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.get_wushu_class_assessments()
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
    app.has_permission('wushu.view', v_school)
    or app.has_permission('wushu.manage', v_school)
    or app.is_super_admin()
  ) then
    raise exception 'Accès aux évaluations Wushu refusé';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id,
    'evaluation_date', a.evaluation_date,
    'max_score', a.max_score,
    'skill_area', a.skill_area,
    'is_published', a.is_published,
    'grade_count', (
      select count(*) from public.wushu_evaluations we
      where we.class_assessment_id = a.id and we.score is not null
    ),
    'school_years', jsonb_build_object('name', sy.name),
    'academic_periods', jsonb_build_object('name', ap.name),
    'wushu_groups', jsonb_build_object('name', g.name, 'level', g.level),
    'employees', jsonb_build_object('first_name', e.first_name, 'last_name', e.last_name),
    'assessment_types', jsonb_build_object('name', at.name)
  ) order by a.evaluation_date desc), '[]'::jsonb)
  into v_result
  from public.wushu_class_assessments a
  join public.school_years sy on sy.id = a.school_year_id
  join public.academic_periods ap on ap.id = a.period_id
  join public.wushu_groups g on g.id = a.group_id
  join public.employees e on e.id = a.teacher_id
  join public.assessment_types at on at.id = a.assessment_type_id
  where a.school_id = v_school;

  return v_result;
end;
$$;

create or replace function public.create_wushu_class_assessment(
  p_school_year_id uuid,
  p_period_id uuid,
  p_group_id uuid,
  p_skill_area text,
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
  v_group public.wushu_groups%rowtype;
  v_teacher public.employees%rowtype;
  v_type public.assessment_types%rowtype;
  v_id uuid;
begin
  select u.school_id into v_school
  from public.users u
  where u.id = auth.uid() and u.status = 'active'::app.user_status;

  if v_school is null or not (
    app.has_permission('wushu.manage', v_school) or app.is_super_admin()
  ) then
    raise exception 'Accès à la création des évaluations Wushu refusé';
  end if;

  select * into v_year from public.school_years where id = p_school_year_id;
  if not found or v_year.school_id <> v_school then raise exception 'Année scolaire invalide'; end if;

  select * into v_period from public.academic_periods where id = p_period_id;
  if not found or v_period.school_year_id <> v_year.id then
    raise exception 'Période et année scolaire incompatibles';
  end if;
  if v_period.is_closed then raise exception 'La période choisie est clôturée'; end if;
  if p_evaluation_date < v_period.start_date or p_evaluation_date > v_period.end_date then
    raise exception 'La date doit être comprise dans la période choisie';
  end if;

  select * into v_group from public.wushu_groups where id = p_group_id;
  if not found or v_group.school_id <> v_school or not v_group.is_active
    or v_group.education_stage is null
    or not app.can_access_education_stage(v_school, v_group.education_stage) then
    raise exception 'Groupe Wushu invalide ou hors du cycle autorisé';
  end if;
  if v_group.coach_employee_id is null or v_group.coach_employee_id <> p_teacher_id then
    raise exception 'L’enseignant doit être le coach affecté au groupe Wushu';
  end if;

  select * into v_teacher from public.employees where id = p_teacher_id;
  if not found or v_teacher.school_id <> v_school or v_teacher.status <> 'active' then
    raise exception 'Coach Wushu invalide ou inactif';
  end if;

  select * into v_type from public.assessment_types where id = p_assessment_type_id;
  if not found or v_type.school_id <> v_school or not v_type.is_active then
    raise exception 'Type d’évaluation invalide ou inactif';
  end if;

  if p_skill_area is null or length(btrim(p_skill_area)) not between 1 and 160 then
    raise exception 'Le domaine technique est obligatoire';
  end if;
  if p_max_score is null or p_max_score <= 0 then raise exception 'Barème maximum invalide'; end if;

  if exists (
    select 1
    from public.student_wushu sw
    join public.students st on st.id = sw.student_id and st.school_id = v_school
    where sw.school_id = v_school and sw.group_id = v_group.id
      and sw.status in ('active', 'completed')
      and st.education_stage is not null
      and not app.can_access_education_stage(v_school, st.education_stage)
      and not app.can_access_student(st.id)
  ) then
    raise exception 'Le groupe contient des élèves hors du cycle autorisé';
  end if;

  insert into public.wushu_class_assessments(
    school_id, school_year_id, period_id, group_id, skill_area, teacher_id,
    assessment_type_id, evaluation_date, max_score, created_by
  ) values (
    v_school, v_year.id, v_period.id, v_group.id, btrim(p_skill_area), v_teacher.id,
    v_type.id, p_evaluation_date, p_max_score, auth.uid()
  ) returning id into v_id;

  insert into public.wushu_evaluations(
    school_id, student_id, evaluation_date, evaluation_type, max_score,
    skill_area, evaluator_id, class_assessment_id
  )
  select v_school, sw.student_id, p_evaluation_date, v_type.name, p_max_score,
    btrim(p_skill_area), v_teacher.id, v_id
  from public.student_wushu sw
  where sw.school_id = v_school and sw.group_id = v_group.id
    and sw.status in ('active', 'completed');

  return v_id;
end;
$$;

create or replace function public.get_wushu_class_assessment_grade_sheet(p_assessment_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ass public.wushu_class_assessments%rowtype;
  v_result jsonb;
begin
  select * into v_ass from public.wushu_class_assessments where id = p_assessment_id;
  if not found or not (
    app.is_super_admin()
    or app.has_permission('wushu.manage', v_ass.school_id)
    or app.has_permission('wushu.view', v_ass.school_id)
  ) then
    raise exception 'Évaluation Wushu introuvable ou accès refusé';
  end if;

  select jsonb_build_object(
    'assessment', jsonb_build_object(
      'id', a.id,
      'evaluation_date', a.evaluation_date,
      'max_score', a.max_score,
      'skill_area', a.skill_area,
      'is_published', a.is_published,
      'can_manage', app.is_super_admin() or app.has_permission('wushu.manage', a.school_id),
      'can_publish', app.is_super_admin() or app.has_permission('wushu.publish', a.school_id),
      'grade_count', (
        select count(*) from public.wushu_evaluations we
        where we.class_assessment_id = a.id and we.score is not null
      ),
      'school_years', jsonb_build_object('name', sy.name),
      'academic_periods', jsonb_build_object('name', ap.name, 'is_closed', ap.is_closed),
      'wushu_groups', jsonb_build_object('name', g.name, 'level', g.level),
      'employees', jsonb_build_object('first_name', e.first_name, 'last_name', e.last_name),
      'assessment_types', jsonb_build_object('name', at.name)
    ),
    'students', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', we.id,
        'student_id', we.student_id,
        'students', jsonb_build_object(
          'first_name', st.first_name,
          'last_name', st.last_name,
          'student_number', st.student_number
        ),
        'grade', jsonb_build_object(
          'score', we.score,
          'grade_awarded', we.grade_awarded,
          'observation', we.observation
        )
      ) order by st.last_name, st.first_name)
      from public.wushu_evaluations we
      join public.students st on st.id = we.student_id
      where we.class_assessment_id = a.id
    ), '[]'::jsonb)
  ) into v_result
  from public.wushu_class_assessments a
  join public.school_years sy on sy.id = a.school_year_id
  join public.academic_periods ap on ap.id = a.period_id
  join public.wushu_groups g on g.id = a.group_id
  join public.employees e on e.id = a.teacher_id
  join public.assessment_types at on at.id = a.assessment_type_id
  where a.id = v_ass.id;

  return v_result;
end;
$$;

create or replace function public.save_wushu_class_assessment_grades(
  p_assessment_id uuid,
  p_grades jsonb
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ass public.wushu_class_assessments%rowtype;
  v_item jsonb;
  v_student_id uuid;
  v_score numeric;
  v_grade text;
  v_observation text;
  v_count integer := 0;
begin
  if jsonb_typeof(p_grades) is distinct from 'array' then raise exception 'Liste de notes invalide'; end if;
  if jsonb_array_length(p_grades) = 0 then raise exception 'Aucune note à enregistrer'; end if;

  select * into v_ass from public.wushu_class_assessments where id = p_assessment_id for update;
  if not found or not (
    app.is_super_admin() or app.has_permission('wushu.manage', v_ass.school_id)
  ) then
    raise exception 'Évaluation Wushu introuvable ou accès refusé';
  end if;
  if v_ass.is_published then raise exception 'Évaluation publiée : les notes sont verrouillées'; end if;
  if exists (select 1 from public.academic_periods ap where ap.id = v_ass.period_id and ap.is_closed) then
    raise exception 'La période est clôturée';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_grades) item
    group by (item->>'student_id')::uuid
    having count(*) > 1
  ) then
    raise exception 'Un élève apparaît plusieurs fois dans la liste des notes';
  end if;

  for v_item in select * from jsonb_array_elements(p_grades) loop
    v_student_id := (v_item->>'student_id')::uuid;
    v_score := nullif(v_item->>'score', '')::numeric;
    v_grade := nullif(trim(v_item->>'grade_awarded'), '');
    v_observation := nullif(trim(v_item->>'observation'), '');

    if v_score is null then raise exception 'La note est obligatoire pour chaque ligne envoyée'; end if;
    if v_score < 0 or v_score > v_ass.max_score then raise exception 'Une note dépasse le barème maximum'; end if;
    if length(v_grade) > 120 then raise exception 'Un grade dépasse la longueur maximale autorisée'; end if;
    if length(v_observation) > 2000 then raise exception 'Une observation dépasse la longueur maximale autorisée'; end if;

    update public.wushu_evaluations
    set score = v_score, grade_awarded = v_grade, observation = v_observation
    where class_assessment_id = v_ass.id and student_id = v_student_id;
    if not found then raise exception 'Élève non inscrit dans cette évaluation'; end if;
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

create or replace function public.publish_wushu_class_assessment(p_assessment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ass public.wushu_class_assessments%rowtype;
begin
  select * into v_ass from public.wushu_class_assessments where id = p_assessment_id for update;
  if not found or not (
    app.is_super_admin() or app.has_permission('wushu.publish', v_ass.school_id)
  ) then
    raise exception 'Évaluation Wushu introuvable ou accès de publication refusé';
  end if;
  if exists (select 1 from public.academic_periods ap where ap.id = v_ass.period_id and ap.is_closed) then
    raise exception 'La période est clôturée';
  end if;
  if not exists (
    select 1 from public.wushu_evaluations we
    where we.class_assessment_id = v_ass.id and we.score is not null
  ) then
    raise exception 'Saisissez au moins une note avant de publier';
  end if;

  update public.wushu_class_assessments
  set is_published = true, published_at = coalesce(published_at, now())
  where id = v_ass.id;
  update public.wushu_evaluations
  set is_published = true, published_at = coalesce(published_at, now())
  where class_assessment_id = v_ass.id and score is not null;
end;
$$;

create or replace function public.set_wushu_evaluation_published(
  p_evaluation_id uuid,
  p_published boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
  v_class_assessment_id uuid;
begin
  select school_id, class_assessment_id
  into v_school, v_class_assessment_id
  from public.wushu_evaluations
  where id = p_evaluation_id;

  if v_school is null then raise exception 'Évaluation introuvable'; end if;
  if v_class_assessment_id is not null then
    raise exception 'Publiez les évaluations de groupe depuis leur feuille de notes';
  end if;
  if not (app.has_permission('wushu.publish', v_school) or app.is_super_admin()) then
    raise exception 'Permission de publication Wushu insuffisante';
  end if;

  if p_published then
    update public.wushu_evaluations
    set is_published = true, published_at = now()
    where id = p_evaluation_id;
  else
    update public.wushu_evaluations
    set is_published = false, published_at = null
    where id = p_evaluation_id;
  end if;
end;
$$;

revoke all on function public.get_wushu_class_assessment_form_options() from public, anon;
revoke all on function public.get_wushu_class_assessments() from public, anon;
revoke all on function public.create_wushu_class_assessment(uuid,uuid,uuid,text,uuid,uuid,date,numeric) from public, anon;
revoke all on function public.get_wushu_class_assessment_grade_sheet(uuid) from public, anon;
revoke all on function public.save_wushu_class_assessment_grades(uuid,jsonb) from public, anon;
revoke all on function public.publish_wushu_class_assessment(uuid) from public, anon;
revoke all on function public.set_wushu_evaluation_published(uuid,boolean) from public, anon;

grant execute on function public.get_wushu_class_assessment_form_options() to authenticated;
grant execute on function public.get_wushu_class_assessments() to authenticated;
grant execute on function public.create_wushu_class_assessment(uuid,uuid,uuid,text,uuid,uuid,date,numeric) to authenticated;
grant execute on function public.get_wushu_class_assessment_grade_sheet(uuid) to authenticated;
grant execute on function public.save_wushu_class_assessment_grades(uuid,jsonb) to authenticated;
grant execute on function public.publish_wushu_class_assessment(uuid) to authenticated;
grant execute on function public.set_wushu_evaluation_published(uuid,boolean) to authenticated;

commit;
