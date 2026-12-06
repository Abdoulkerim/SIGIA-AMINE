begin;

create table public.tahfiz_class_assessments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  school_year_id uuid not null references public.school_years(id) on delete cascade,
  period_id uuid not null references public.academic_periods(id) on delete restrict,
  class_id uuid not null references public.classes(id) on delete cascade,
  surah_id smallint not null references public.quran_surahs(id) on delete restrict,
  teacher_id uuid not null references public.employees(id) on delete restrict,
  assessment_type_id uuid not null references public.assessment_types(id) on delete restrict,
  evaluation_date date not null,
  max_score numeric(8,2) not null check (max_score > 0),
  is_published boolean not null default false,
  published_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index tahfiz_class_assessments_school_date_idx
  on public.tahfiz_class_assessments(school_id, evaluation_date desc);

alter table public.tahfiz_class_assessments enable row level security;
revoke all on public.tahfiz_class_assessments from public, anon, authenticated;
grant select on public.tahfiz_class_assessments to authenticated;

create policy tahfiz_class_assessments_view
  on public.tahfiz_class_assessments for select to authenticated
  using (
    app.has_permission('tahfiz.view', school_id)
    or app.has_permission('tahfiz.manage', school_id)
    or app.is_super_admin()
  );

create policy tahfiz_class_assessments_manage
  on public.tahfiz_class_assessments for all to authenticated
  using (app.has_permission('tahfiz.manage', school_id) or app.is_super_admin())
  with check (app.has_permission('tahfiz.manage', school_id) or app.is_super_admin());

alter table public.tahfiz_sessions
  add column class_assessment_id uuid
    references public.tahfiz_class_assessments(id) on delete cascade,
  add column max_score numeric(8,2)
    check (max_score is null or max_score > 0);

create index tahfiz_sessions_class_assessment_idx
  on public.tahfiz_sessions(class_assessment_id, student_id);

create or replace function public.set_tahfiz_session_published(p_session_id uuid, p_published boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
  v_class_assessment uuid;
begin
  select school_id, class_assessment_id
  into v_school, v_class_assessment
  from public.tahfiz_sessions
  where id = p_session_id;

  if v_school is null or not (
    app.has_permission('tahfiz.manage', v_school) or app.is_super_admin()
  ) then
    raise exception 'Séance Tahfiz introuvable ou accès refusé';
  end if;
  if v_class_assessment is not null then
    raise exception 'Publiez cette évaluation depuis son écran de saisie des notes';
  end if;

  update public.tahfiz_sessions set is_published = p_published where id = p_session_id;
end;
$$;

create or replace function public.get_tahfiz_class_assessment_form_options()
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
    raise exception 'Accès à la création des évaluations Tahfiz refusé';
  end if;

  return jsonb_build_object(
    'years', coalesce((
      select jsonb_agg(jsonb_build_object('id', sy.id, 'name', sy.name, 'is_current', sy.is_current)
        order by sy.start_date desc)
      from public.school_years sy where sy.school_id = v_school
    ), '[]'::jsonb),
    'periods', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', ap.id, 'name', ap.name, 'school_year_id', ap.school_year_id, 'is_closed', ap.is_closed
      ) order by ap.sequence_no)
      from public.academic_periods ap
      join public.school_years sy on sy.id = ap.school_year_id
      where sy.school_id = v_school
    ), '[]'::jsonb),
    'classes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id, 'name', c.name, 'code', c.code, 'school_year_id', c.school_year_id
      ) order by c.name)
      from public.classes c
      where c.school_id = v_school and c.is_active
    ), '[]'::jsonb),
    'surahs', coalesce((
      select jsonb_agg(jsonb_build_object('id', q.id, 'name_fr', q.name_fr, 'name_ar', q.name_ar)
        order by q.surah_number)
      from public.quran_surahs q
    ), '[]'::jsonb),
    'teachers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id, 'first_name', e.first_name, 'last_name', e.last_name, 'job_title', e.job_title
      ) order by e.last_name, e.first_name)
      from public.employees e
      where e.school_id = v_school and e.status = 'active'
    ), '[]'::jsonb),
    'types', coalesce((
      select jsonb_agg(jsonb_build_object('id', at.id, 'name', at.name) order by at.name)
      from public.assessment_types at
      where at.school_id = v_school and at.is_active
    ), '[]'::jsonb)
  );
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
    'classes', jsonb_build_object('name', c.name, 'code', c.code),
    'quran_surahs', jsonb_build_object('name_fr', q.name_fr, 'name_ar', q.name_ar),
    'employees', jsonb_build_object('first_name', e.first_name, 'last_name', e.last_name),
    'assessment_types', jsonb_build_object('name', at.name)
  ) order by a.evaluation_date desc), '[]'::jsonb)
  into v_result
  from public.tahfiz_class_assessments a
  join public.school_years sy on sy.id = a.school_year_id
  join public.academic_periods ap on ap.id = a.period_id
  join public.classes c on c.id = a.class_id
  join public.quran_surahs q on q.id = a.surah_id
  join public.employees e on e.id = a.teacher_id
  join public.assessment_types at on at.id = a.assessment_type_id
  where a.school_id = v_school;

  return v_result;
end;
$$;

create or replace function public.create_tahfiz_class_assessment(
  p_school_year_id uuid,
  p_period_id uuid,
  p_class_id uuid,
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
  v_class public.classes%rowtype;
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

  select * into v_class from public.classes where id = p_class_id;
  if not found or v_class.school_id <> v_school or v_class.school_year_id <> v_year.id or not v_class.is_active then
    raise exception 'Classe invalide pour cette année scolaire';
  end if;
  if not exists (select 1 from public.quran_surahs where id = p_surah_id) then
    raise exception 'Sourate invalide';
  end if;

  select * into v_teacher from public.employees where id = p_teacher_id;
  if not found or v_teacher.school_id <> v_school or v_teacher.status <> 'active' then
    raise exception 'Enseignant invalide ou inactif';
  end if;

  select * into v_type from public.assessment_types where id = p_assessment_type_id;
  if not found or v_type.school_id <> v_school or not v_type.is_active then
    raise exception 'Type d’évaluation invalide ou inactif';
  end if;
  if p_max_score is null or p_max_score <= 0 then raise exception 'Barème maximum invalide'; end if;

  if not exists (
    select 1
    from public.enrollments en
    join public.student_tahfiz st
      on st.student_id = en.student_id and st.school_id = v_school
      and st.status in ('active', 'paused', 'completed')
    where en.school_id = v_school and en.school_year_id = v_year.id
      and en.class_id = v_class.id and en.status = 'enrolled'
  ) then
    raise exception 'Aucun élève avec un profil Tahfiz n’est inscrit dans cette classe pour cette année';
  end if;

  insert into public.tahfiz_class_assessments(
    school_id, school_year_id, period_id, class_id, surah_id, teacher_id,
    assessment_type_id, evaluation_date, max_score, created_by
  ) values (
    v_school, v_year.id, v_period.id, v_class.id, p_surah_id, v_teacher.id,
    v_type.id, p_evaluation_date, p_max_score, auth.uid()
  ) returning id into v_id;

  insert into public.tahfiz_sessions(
    school_id, student_id, session_date, session_type, surah_id, score,
    teacher_id, attendance_status, is_published, class_assessment_id, max_score
  )
  select v_school, enrolled.student_id, p_evaluation_date, 'evaluation', p_surah_id,
    null, v_teacher.id, 'present', false, v_id, p_max_score
  from (
    select distinct en.student_id
    from public.enrollments en
    join public.students st on st.id = en.student_id and st.school_id = v_school
    join public.student_tahfiz profile
      on profile.student_id = en.student_id and profile.school_id = v_school
      and profile.status in ('active', 'paused', 'completed')
    where en.school_id = v_school and en.school_year_id = v_year.id
      and en.class_id = v_class.id and en.status = 'enrolled'
  ) enrolled;

  return v_id;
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
      'classes', jsonb_build_object('name', c.name, 'code', c.code),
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
  join public.classes c on c.id = a.class_id
  join public.quran_surahs q on q.id = a.surah_id
  join public.employees e on e.id = a.teacher_id
  join public.assessment_types at on at.id = a.assessment_type_id
  where a.id = v_ass.id;

  return v_result;
end;
$$;

create or replace function public.save_tahfiz_class_assessment_grades(
  p_assessment_id uuid,
  p_grades jsonb
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ass public.tahfiz_class_assessments%rowtype;
  v_item jsonb;
  v_student_id uuid;
  v_score numeric;
  v_observation text;
  v_count integer := 0;
begin
  if jsonb_typeof(p_grades) is distinct from 'array' then raise exception 'Liste de notes invalide'; end if;
  if jsonb_array_length(p_grades) = 0 then raise exception 'Aucune note à enregistrer'; end if;

  select * into v_ass from public.tahfiz_class_assessments where id = p_assessment_id for update;
  if not found or not (
    app.is_super_admin() or app.has_permission('tahfiz.manage', v_ass.school_id)
  ) then
    raise exception 'Évaluation Tahfiz introuvable ou accès refusé';
  end if;
  if v_ass.is_published then raise exception 'Évaluation publiée : les notes sont verrouillées'; end if;
  if exists (select 1 from public.academic_periods ap where ap.id = v_ass.period_id and ap.is_closed) then
    raise exception 'La période est clôturée';
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_grades) item
    group by (item->>'student_id')::uuid having count(*) > 1
  ) then
    raise exception 'Un élève apparaît plusieurs fois dans la liste des notes';
  end if;

  for v_item in select * from jsonb_array_elements(p_grades) loop
    v_student_id := (v_item->>'student_id')::uuid;
    v_score := nullif(v_item->>'score', '')::numeric;
    v_observation := nullif(trim(v_item->>'observation'), '');
    if v_score is null then raise exception 'La note est obligatoire pour chaque ligne envoyée'; end if;
    if v_score < 0 or v_score > v_ass.max_score then raise exception 'Une note dépasse le barème maximum'; end if;
    if length(v_observation) > 2000 then raise exception 'Une observation dépasse la longueur maximale autorisée'; end if;

    update public.tahfiz_sessions
    set score = v_score, observation = v_observation
    where class_assessment_id = v_ass.id and student_id = v_student_id;
    if not found then raise exception 'Élève non inscrit dans cette évaluation'; end if;
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

create or replace function public.publish_tahfiz_class_assessment(p_assessment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ass public.tahfiz_class_assessments%rowtype;
begin
  select * into v_ass from public.tahfiz_class_assessments where id = p_assessment_id for update;
  if not found or not (
    app.is_super_admin() or app.has_permission('tahfiz.manage', v_ass.school_id)
  ) then
    raise exception 'Évaluation Tahfiz introuvable ou accès refusé';
  end if;
  if exists (select 1 from public.academic_periods ap where ap.id = v_ass.period_id and ap.is_closed) then
    raise exception 'La période est clôturée';
  end if;
  if not exists (
    select 1 from public.tahfiz_sessions ts
    where ts.class_assessment_id = v_ass.id and ts.score is not null
  ) then
    raise exception 'Saisissez au moins une note avant de publier';
  end if;

  update public.tahfiz_class_assessments
  set is_published = true, published_at = coalesce(published_at, now())
  where id = v_ass.id;
  update public.tahfiz_sessions
  set is_published = true
  where class_assessment_id = v_ass.id and score is not null;
end;
$$;

create or replace function public.generate_specialized_report_cards(
  p_module text,
  p_period_start date,
  p_period_end date,
  p_school_id uuid
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_school uuid;
  v_count integer := 0;
  v_rows integer := 0;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_module is null or p_module not in ('wushu', 'arabic', 'tahfiz')
    or p_period_start is null or p_period_end is null or p_period_start > p_period_end then
    raise exception 'Paramètres de bulletin invalides';
  end if;
  if p_school_id is null then raise exception 'SCHOOL_REQUIRED'; end if;
  if not coalesce(app.has_permission(p_module || '.manage', p_school_id) or app.is_super_admin(), false) then
    raise exception 'Permission de gestion du groupe requise';
  end if;

  v_school := p_school_id;
  if p_module = 'wushu' then
    insert into public.specialized_report_cards(
      school_id, student_id, module, period_start, period_end,
      average_score, evaluation_count, evaluations, created_by, updated_at
    )
    select v_school, e.student_id, p_module, p_period_start, p_period_end,
      round(avg(e.score)::numeric, 2), count(*)::int,
      jsonb_agg(jsonb_build_object(
        'date', e.evaluation_date, 'type', e.evaluation_type, 'score', e.score,
        'max_score', e.max_score, 'grade', e.grade_awarded, 'area', e.skill_area,
        'observation', e.observation
      ) order by e.evaluation_date),
      auth.uid(), now()
    from public.wushu_evaluations e
    where e.school_id = v_school and e.evaluation_date between p_period_start and p_period_end
      and e.score is not null and e.is_published
    group by e.student_id
    on conflict (school_id, module, student_id, period_start, period_end)
    do update set average_score = excluded.average_score, evaluation_count = excluded.evaluation_count,
      evaluations = excluded.evaluations, updated_at = now()
    where public.specialized_report_cards.status = 'draft';
  elsif p_module = 'arabic' then
    insert into public.specialized_report_cards(
      school_id, student_id, module, period_start, period_end,
      average_score, evaluation_count, evaluations, created_by, updated_at
    )
    select v_school, e.student_id, p_module, p_period_start, p_period_end,
      round(avg(case when a.max_score is null then e.score else e.score * 20 / a.max_score end)::numeric, 2),
      count(*)::int,
      jsonb_agg(jsonb_build_object(
        'date', e.evaluation_date, 'type', e.title, 'score', e.score,
        'max_score', coalesce(a.max_score, 20), 'area', e.skill_area,
        'observation', e.observation
      ) order by e.evaluation_date),
      auth.uid(), now()
    from public.arabic_evaluations e
    left join public.arabic_class_assessments a on a.id = e.class_assessment_id
    where e.school_id = v_school and e.evaluation_date between p_period_start and p_period_end
      and e.score is not null and e.is_published
    group by e.student_id
    on conflict (school_id, module, student_id, period_start, period_end)
    do update set average_score = excluded.average_score, evaluation_count = excluded.evaluation_count,
      evaluations = excluded.evaluations, updated_at = now()
    where public.specialized_report_cards.status = 'draft';
  else
    insert into public.specialized_report_cards(
      school_id, student_id, module, period_start, period_end,
      average_score, evaluation_count, evaluations, created_by, updated_at
    )
    select v_school, e.student_id, p_module, p_period_start, p_period_end,
      round(avg(case when e.max_score is null then e.score else e.score * 20 / e.max_score end)::numeric, 2),
      count(*)::int,
      jsonb_agg(jsonb_build_object(
        'date', e.session_date, 'type', coalesce(at.name, 'Évaluation Tahfiz'), 'score', e.score,
        'max_score', coalesce(e.max_score, 20), 'surah', q.name_fr,
        'area', q.name_ar, 'observation', e.observation
      ) order by e.session_date),
      auth.uid(), now()
    from public.tahfiz_sessions e
    left join public.quran_surahs q on q.id = e.surah_id
    left join public.tahfiz_class_assessments ca on ca.id = e.class_assessment_id
    left join public.assessment_types at on at.id = ca.assessment_type_id
    where e.school_id = v_school and e.session_date between p_period_start and p_period_end
      and e.session_type = 'evaluation' and e.score is not null and e.is_published
    group by e.student_id
    on conflict (school_id, module, student_id, period_start, period_end)
    do update set average_score = excluded.average_score, evaluation_count = excluded.evaluation_count,
      evaluations = excluded.evaluations, updated_at = now()
    where public.specialized_report_cards.status = 'draft';
  end if;

  get diagnostics v_rows = row_count;
  v_count := v_count + v_rows;
  return v_count;
end;
$$;

revoke all on function public.get_tahfiz_class_assessment_form_options() from public, anon;
revoke all on function public.get_tahfiz_class_assessments() from public, anon;
revoke all on function public.create_tahfiz_class_assessment(uuid,uuid,uuid,smallint,uuid,uuid,date,numeric) from public, anon;
revoke all on function public.get_tahfiz_class_assessment_grade_sheet(uuid) from public, anon;
revoke all on function public.save_tahfiz_class_assessment_grades(uuid,jsonb) from public, anon;
revoke all on function public.publish_tahfiz_class_assessment(uuid) from public, anon;
grant execute on function public.get_tahfiz_class_assessment_form_options() to authenticated;
grant execute on function public.get_tahfiz_class_assessments() to authenticated;
grant execute on function public.create_tahfiz_class_assessment(uuid,uuid,uuid,smallint,uuid,uuid,date,numeric) to authenticated;
grant execute on function public.get_tahfiz_class_assessment_grade_sheet(uuid) to authenticated;
grant execute on function public.save_tahfiz_class_assessment_grades(uuid,jsonb) to authenticated;
grant execute on function public.publish_tahfiz_class_assessment(uuid) to authenticated;

commit;
