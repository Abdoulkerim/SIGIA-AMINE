begin;

create table public.arabic_level_subject_teacher_assignments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  arabic_level_id uuid not null references public.arabic_levels(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete restrict,
  teacher_id uuid not null references public.employees(id) on delete restrict,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, arabic_level_id, subject_id, teacher_id)
);

create table public.tahfiz_level_surah_teacher_assignments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  tahfiz_level_id uuid not null references public.tahfiz_levels(id) on delete cascade,
  surah_id smallint not null references public.quran_surahs(id) on delete restrict,
  teacher_id uuid not null references public.employees(id) on delete restrict,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, tahfiz_level_id, surah_id, teacher_id)
);

create table public.wushu_subjects (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint wushu_subjects_name_not_blank check (length(trim(name)) > 0)
);

create unique index wushu_subjects_school_name_ci
  on public.wushu_subjects (school_id, lower(trim(name)));

create table public.wushu_group_subject_teacher_assignments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  group_id uuid not null references public.wushu_groups(id) on delete cascade,
  subject_id uuid not null references public.wushu_subjects(id) on delete restrict,
  teacher_id uuid not null references public.employees(id) on delete restrict,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, group_id, subject_id, teacher_id)
);

create index arabic_level_subject_teacher_assignments_lookup_idx
  on public.arabic_level_subject_teacher_assignments
    (school_id, arabic_level_id, subject_id, is_active);
create index tahfiz_level_surah_teacher_assignments_lookup_idx
  on public.tahfiz_level_surah_teacher_assignments
    (school_id, tahfiz_level_id, surah_id, is_active);
create index wushu_group_subject_teacher_assignments_lookup_idx
  on public.wushu_group_subject_teacher_assignments
    (school_id, group_id, subject_id, is_active);

create trigger trg_arabic_level_subject_teacher_assignments_updated_at
before update on public.arabic_level_subject_teacher_assignments
for each row execute function app.set_updated_at();
create trigger trg_tahfiz_level_surah_teacher_assignments_updated_at
before update on public.tahfiz_level_surah_teacher_assignments
for each row execute function app.set_updated_at();
create trigger trg_wushu_subjects_updated_at
before update on public.wushu_subjects
for each row execute function app.set_updated_at();
create trigger trg_wushu_group_subject_teacher_assignments_updated_at
before update on public.wushu_group_subject_teacher_assignments
for each row execute function app.set_updated_at();

alter table public.arabic_level_subject_teacher_assignments enable row level security;
alter table public.tahfiz_level_surah_teacher_assignments enable row level security;
alter table public.wushu_subjects enable row level security;
alter table public.wushu_group_subject_teacher_assignments enable row level security;

create policy arabic_level_subject_teacher_assignments_select
on public.arabic_level_subject_teacher_assignments
for select to authenticated
using (
  app.is_super_admin()
  or (
    school_id in (select app.my_school_ids())
    and (app.has_permission('arabic.view', school_id) or app.has_permission('arabic.manage', school_id))
  )
);

create policy tahfiz_level_surah_teacher_assignments_select
on public.tahfiz_level_surah_teacher_assignments
for select to authenticated
using (
  app.is_super_admin()
  or (
    school_id in (select app.my_school_ids())
    and (app.has_permission('tahfiz.view', school_id) or app.has_permission('tahfiz.manage', school_id))
  )
);

create policy wushu_subjects_select
on public.wushu_subjects
for select to authenticated
using (
  app.is_super_admin()
  or (
    school_id in (select app.my_school_ids())
    and (app.has_permission('wushu.view', school_id) or app.has_permission('wushu.manage', school_id))
  )
);

create policy wushu_group_subject_teacher_assignments_select
on public.wushu_group_subject_teacher_assignments
for select to authenticated
using (
  app.is_super_admin()
  or (
    school_id in (select app.my_school_ids())
    and (app.has_permission('wushu.view', school_id) or app.has_permission('wushu.manage', school_id))
  )
);

grant select on public.arabic_level_subject_teacher_assignments,
  public.tahfiz_level_surah_teacher_assignments,
  public.wushu_subjects,
  public.wushu_group_subject_teacher_assignments to authenticated;
revoke insert, update, delete on public.arabic_level_subject_teacher_assignments,
  public.tahfiz_level_surah_teacher_assignments,
  public.wushu_subjects,
  public.wushu_group_subject_teacher_assignments from anon, authenticated;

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

create or replace function public.create_wushu_subject(
  p_name text,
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
    app.has_permission('wushu.manage', v_school) or app.is_super_admin()
  ) then
    raise exception 'Accès à la création des matières Wushu refusé';
  end if;
  if p_name is null or length(trim(p_name)) not between 1 and 120 then
    raise exception 'Nom de matière Wushu invalide';
  end if;

  insert into public.wushu_subjects (school_id, name, description)
  values (v_school, trim(p_name), nullif(trim(p_description), ''))
  returning id into v_id;

  return v_id;
end;
$$;

create or replace function public.set_arabic_subject_active(p_subject_id uuid, p_is_active boolean)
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
  ) then raise exception 'Accès aux matières Arabe refusé'; end if;

  update public.subjects
  set is_active = p_is_active
  where id = p_subject_id and school_id = v_school and domain = 'arabe'
  returning id into v_id;
  if v_id is null then raise exception 'Matière Arabe introuvable'; end if;
  return v_id;
end;
$$;

create or replace function public.set_wushu_subject_active(p_subject_id uuid, p_is_active boolean)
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
    app.has_permission('wushu.manage', v_school) or app.is_super_admin()
  ) then raise exception 'Accès aux matières Wushu refusé'; end if;

  update public.wushu_subjects
  set is_active = p_is_active
  where id = p_subject_id and school_id = v_school
  returning id into v_id;
  if v_id is null then raise exception 'Matière Wushu introuvable'; end if;
  return v_id;
end;
$$;

create or replace function public.assign_arabic_level_subject_teacher(
  p_level_id uuid,
  p_subject_id uuid,
  p_teacher_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
  v_level public.arabic_levels%rowtype;
  v_subject public.subjects%rowtype;
  v_id uuid;
begin
  select u.school_id into v_school
  from public.users u
  where u.id = auth.uid() and u.status = 'active'::app.user_status;
  if v_school is null or not (
    app.has_permission('arabic.manage', v_school) or app.is_super_admin()
  ) then raise exception 'Accès aux affectations Arabe refusé'; end if;

  select * into v_level from public.arabic_levels
  where id = p_level_id and school_id = v_school and is_active;
  if not found or not app.can_access_education_stage(v_school, v_level.education_stage) then
    raise exception 'Niveau Arabe invalide ou hors du cycle autorisé';
  end if;
  select * into v_subject from public.subjects
  where id = p_subject_id and school_id = v_school and domain = 'arabe' and is_active;
  if not found or (v_subject.education_stage is not null
    and v_level.education_stage is not null
    and v_subject.education_stage <> v_level.education_stage) then
    raise exception 'Matière Arabe invalide pour ce niveau';
  end if;
  if not exists (
    select 1 from public.employees e
    join public.teacher_profiles tp on tp.employee_id = e.id
    where e.id = p_teacher_id and e.school_id = v_school and e.status = 'active'
  ) then raise exception 'Enseignant Arabe invalide ou inactif'; end if;

  insert into public.arabic_level_subject_teacher_assignments (
    school_id, arabic_level_id, subject_id, teacher_id, is_active
  ) values (v_school, v_level.id, v_subject.id, p_teacher_id, true)
  on conflict (school_id, arabic_level_id, subject_id, teacher_id)
  do update set is_active = true
  returning id into v_id;
  return v_id;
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
  v_id uuid;
begin
  select u.school_id into v_school from public.users u
  where u.id = auth.uid() and u.status = 'active'::app.user_status;
  if v_school is null or not (
    app.has_permission('arabic.manage', v_school) or app.is_super_admin()
  ) then raise exception 'Accès aux affectations Arabe refusé'; end if;
  update public.arabic_level_subject_teacher_assignments
  set is_active = p_is_active
  where id = p_assignment_id and school_id = v_school
  returning id into v_id;
  if v_id is null then raise exception 'Affectation Arabe introuvable'; end if;
  return v_id;
end;
$$;

create or replace function public.assign_tahfiz_level_surah_teacher(
  p_level_id uuid,
  p_surah_id smallint,
  p_teacher_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
  v_level public.tahfiz_levels%rowtype;
  v_id uuid;
begin
  select u.school_id into v_school from public.users u
  where u.id = auth.uid() and u.status = 'active'::app.user_status;
  if v_school is null or not (
    app.has_permission('tahfiz.manage', v_school) or app.is_super_admin()
  ) then raise exception 'Accès aux affectations Tahfiz refusé'; end if;

  select * into v_level from public.tahfiz_levels
  where id = p_level_id and school_id = v_school and is_active;
  if not found or not app.can_access_education_stage(v_school, v_level.education_stage) then
    raise exception 'Niveau Tahfiz invalide ou hors du cycle autorisé';
  end if;
  if not exists (select 1 from public.quran_surahs where id = p_surah_id) then
    raise exception 'Sourate invalide';
  end if;
  if not exists (
    select 1 from public.employees e
    where e.id = p_teacher_id and e.school_id = v_school and e.status = 'active'
  ) then raise exception 'Enseignant Tahfiz invalide ou inactif'; end if;

  insert into public.tahfiz_level_surah_teacher_assignments (
    school_id, tahfiz_level_id, surah_id, teacher_id, is_active
  ) values (v_school, v_level.id, p_surah_id, p_teacher_id, true)
  on conflict (school_id, tahfiz_level_id, surah_id, teacher_id)
  do update set is_active = true
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.set_tahfiz_level_surah_teacher_assignment_active(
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
  v_id uuid;
begin
  select u.school_id into v_school from public.users u
  where u.id = auth.uid() and u.status = 'active'::app.user_status;
  if v_school is null or not (
    app.has_permission('tahfiz.manage', v_school) or app.is_super_admin()
  ) then raise exception 'Accès aux affectations Tahfiz refusé'; end if;
  update public.tahfiz_level_surah_teacher_assignments
  set is_active = p_is_active
  where id = p_assignment_id and school_id = v_school
  returning id into v_id;
  if v_id is null then raise exception 'Affectation Tahfiz introuvable'; end if;
  return v_id;
end;
$$;

create or replace function public.assign_wushu_group_subject_teacher(
  p_group_id uuid,
  p_subject_id uuid,
  p_teacher_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
  v_group public.wushu_groups%rowtype;
  v_id uuid;
begin
  select u.school_id into v_school from public.users u
  where u.id = auth.uid() and u.status = 'active'::app.user_status;
  if v_school is null or not (
    app.has_permission('wushu.manage', v_school) or app.is_super_admin()
  ) then raise exception 'Accès aux affectations Wushu refusé'; end if;

  select * into v_group from public.wushu_groups
  where id = p_group_id and school_id = v_school and is_active;
  if not found or v_group.education_stage is null
    or not app.can_access_education_stage(v_school, v_group.education_stage) then
    raise exception 'Groupe Wushu invalide ou hors du cycle autorisé';
  end if;
  if not exists (
    select 1 from public.wushu_subjects
    where id = p_subject_id and school_id = v_school and is_active
  ) then raise exception 'Matière Wushu invalide ou inactive'; end if;
  if not exists (
    select 1 from public.teacher_profiles tp
    join public.employees e on e.id = tp.employee_id
    where e.id = p_teacher_id and e.school_id = v_school and e.status = 'active'
      and concat_ws(' ', tp.speciality, tp.pedagogical_role, tp.diploma)
        ilike any (array['%wushu%', '%kung fu%', '%arts martiaux%'])
  ) then raise exception 'Coach Wushu invalide ou inactif'; end if;

  insert into public.wushu_group_subject_teacher_assignments (
    school_id, group_id, subject_id, teacher_id, is_active
  ) values (v_school, v_group.id, p_subject_id, p_teacher_id, true)
  on conflict (school_id, group_id, subject_id, teacher_id)
  do update set is_active = true
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.set_wushu_group_subject_teacher_assignment_active(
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
  v_id uuid;
begin
  select u.school_id into v_school from public.users u
  where u.id = auth.uid() and u.status = 'active'::app.user_status;
  if v_school is null or not (
    app.has_permission('wushu.manage', v_school) or app.is_super_admin()
  ) then raise exception 'Accès aux affectations Wushu refusé'; end if;
  update public.wushu_group_subject_teacher_assignments
  set is_active = p_is_active
  where id = p_assignment_id and school_id = v_school
  returning id into v_id;
  if v_id is null then raise exception 'Affectation Wushu introuvable'; end if;
  return v_id;
end;
$$;

-- Migrate the current responsible teachers into explicit assignments so
-- existing assessment flows continue to work after this change.
insert into public.arabic_level_subject_teacher_assignments
  (school_id, arabic_level_id, subject_id, teacher_id)
select distinct p.school_id, p.arabic_level_id, s.id, p.assigned_teacher_id
from public.student_arabic p
join public.arabic_levels l on l.id = p.arabic_level_id and l.is_active
join public.subjects s on s.school_id = p.school_id and s.domain = 'arabe' and s.is_active
join public.employees e on e.id = p.assigned_teacher_id
join public.teacher_profiles tp on tp.employee_id = e.id
where p.status in ('active', 'paused', 'completed')
  and e.school_id = p.school_id and e.status = 'active'
on conflict do nothing;

insert into public.tahfiz_level_surah_teacher_assignments
  (school_id, tahfiz_level_id, surah_id, teacher_id)
select distinct p.school_id, p.tahfiz_level_id, q.id, p.assigned_teacher_id
from public.student_tahfiz p
join public.tahfiz_levels l on l.id = p.tahfiz_level_id and l.is_active
cross join public.quran_surahs q
join public.employees e on e.id = p.assigned_teacher_id
where p.status in ('active', 'paused', 'completed')
  and e.school_id = p.school_id and e.status = 'active'
on conflict do nothing;

with legacy_subjects as (
  select a.school_id, min(trim(a.skill_area)) as name
  from public.wushu_class_assessments a
  where nullif(trim(a.skill_area), '') is not null
  group by a.school_id, lower(trim(a.skill_area))
)
insert into public.wushu_subjects (school_id, name)
select legacy.school_id, legacy.name
from legacy_subjects legacy
where not exists (
    select 1 from public.wushu_subjects ws
    where ws.school_id = legacy.school_id
      and lower(trim(ws.name)) = lower(trim(legacy.name))
);

insert into public.wushu_subjects (school_id, name)
select schools.school_id, defaults.name
from (select distinct school_id from public.wushu_groups) schools
cross join (values ('Tao imposé'), ('Combat'), ('Technique')) defaults(name)
where not exists (
  select 1 from public.wushu_subjects ws
  where ws.school_id = schools.school_id and lower(trim(ws.name)) = lower(trim(defaults.name))
);

insert into public.wushu_group_subject_teacher_assignments
  (school_id, group_id, subject_id, teacher_id)
select distinct g.school_id, g.id, ws.id, g.coach_employee_id
from public.wushu_groups g
join public.wushu_subjects ws on ws.school_id = g.school_id and ws.is_active
join public.employees e on e.id = g.coach_employee_id and e.school_id = g.school_id and e.status = 'active'
where g.is_active and g.coach_employee_id is not null
on conflict do nothing;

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
  ) then raise exception 'Accès au formulaire d’évaluation Arabe refusé'; end if;

  return jsonb_build_object(
    'years', coalesce((
      select jsonb_agg(jsonb_build_object('id', sy.id, 'name', sy.name, 'is_current', sy.is_current) order by sy.start_date desc)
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
        'id', l.id, 'name', l.name, 'name_fr', l.name_fr, 'code', l.code,
        'education_stage', l.education_stage
      ) order by l.sequence_no, l.name)
      from public.arabic_levels l
      where l.school_id = v_school and l.is_active
        and app.can_access_education_stage(v_school, l.education_stage)
    ), '[]'::jsonb),
    'subjects', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'name', s.name, 'code', s.code, 'education_stage', s.education_stage,
        'weekly_hours', s.weekly_hours, 'description', s.description, 'is_active', s.is_active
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
    'responsibilities', coalesce((
      select jsonb_agg(jsonb_build_object(
        'level_id', a.arabic_level_id, 'subject_id', a.subject_id, 'teacher_id', a.teacher_id
      ) order by a.arabic_level_id, a.subject_id, a.teacher_id)
      from public.arabic_level_subject_teacher_assignments a
      where a.school_id = v_school and a.is_active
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
  ) then raise exception 'Accès au formulaire d’évaluation Tahfiz refusé'; end if;

  return jsonb_build_object(
    'years', coalesce((
      select jsonb_agg(jsonb_build_object('id', sy.id, 'name', sy.name, 'is_current', sy.is_current) order by sy.start_date desc)
      from public.school_years sy where sy.school_id = v_school
    ), '[]'::jsonb),
    'periods', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', ap.id, 'name', ap.name, 'school_year_id', ap.school_year_id,
        'is_closed', ap.is_closed
      ) order by ap.sequence_no)
      from public.academic_periods ap
      join public.school_years sy on sy.id = ap.school_year_id
      where sy.school_id = v_school and not ap.is_closed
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
      select jsonb_agg(jsonb_build_object('id', q.id, 'name_fr', q.name_fr, 'name_ar', q.name_ar) order by q.surah_number)
      from public.quran_surahs q
    ), '[]'::jsonb),
    'teachers', coalesce((
      select jsonb_agg(jsonb_build_object('id', e.id, 'first_name', e.first_name, 'last_name', e.last_name) order by e.last_name, e.first_name)
      from public.employees e
      where e.school_id = v_school and e.status = 'active'
    ), '[]'::jsonb),
    'responsibilities', coalesce((
      select jsonb_agg(jsonb_build_object(
        'level_id', a.tahfiz_level_id, 'surah_id', a.surah_id, 'teacher_id', a.teacher_id
      ) order by a.tahfiz_level_id, a.surah_id, a.teacher_id)
      from public.tahfiz_level_surah_teacher_assignments a
      where a.school_id = v_school and a.is_active
    ), '[]'::jsonb),
    'types', coalesce((
      select jsonb_agg(jsonb_build_object('id', at.id, 'name', at.name) order by at.name)
      from public.assessment_types at
      where at.school_id = v_school and at.is_active
    ), '[]'::jsonb)
  );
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
  select u.school_id into v_school from public.users u
  where u.id = auth.uid() and u.status = 'active'::app.user_status;
  if v_school is null or not (app.has_permission('arabic.manage', v_school) or app.is_super_admin()) then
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
    select 1 from public.arabic_level_subject_teacher_assignments a
    where a.school_id = v_school and a.arabic_level_id = v_level.id
      and a.subject_id = v_subject.id and a.teacher_id = v_teacher.id and a.is_active
  ) then raise exception 'L’enseignant n’est pas affecté à cette matière et ce niveau Arabe'; end if;
  select * into v_type from public.assessment_types where id = p_assessment_type_id;
  if not found or v_type.school_id <> v_school or not v_type.is_active then
    raise exception 'Type d’évaluation invalide ou inactif';
  end if;
  if p_max_score is null or p_max_score <= 0 then raise exception 'Barème maximum invalide'; end if;
  if not exists (
    select 1 from public.student_arabic p
    join public.students st on st.id = p.student_id and st.school_id = v_school
    where p.school_id = v_school and p.arabic_level_id = v_level.id
      and p.status in ('active', 'paused', 'completed') and app.can_access_student(st.id)
  ) then raise exception 'Aucun élève actif n’est affecté à ce niveau Arabe'; end if;

  insert into public.arabic_class_assessments(
    school_id, school_year_id, period_id, class_id, arabic_level_id,
    subject_id, teacher_id, assessment_type_id, evaluation_date, max_score, created_by
  ) values (
    v_school, v_year.id, v_period.id, null, v_level.id, v_subject.id, v_teacher.id,
    v_type.id, p_evaluation_date, p_max_score, auth.uid()
  ) returning id into v_id;
  insert into public.arabic_evaluations(
    school_id, student_id, period_id, evaluation_date, title, skill_area, evaluator_id, class_assessment_id
  )
  select v_school, p.student_id, v_period.id, p_evaluation_date, v_type.name,
    v_subject.name, v_teacher.id, v_id
  from public.student_arabic p
  join public.students st on st.id = p.student_id and st.school_id = v_school
  where p.school_id = v_school and p.arabic_level_id = v_level.id
    and p.status in ('active', 'paused', 'completed') and app.can_access_student(st.id);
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
  select u.school_id into v_school from public.users u
  where u.id = auth.uid() and u.status = 'active'::app.user_status;
  if v_school is null or not (app.has_permission('tahfiz.manage', v_school) or app.is_super_admin()) then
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
    select 1 from public.tahfiz_level_surah_teacher_assignments a
    where a.school_id = v_school and a.tahfiz_level_id = v_level.id
      and a.surah_id = p_surah_id and a.teacher_id = v_teacher.id and a.is_active
  ) then raise exception 'L’enseignant n’est pas affecté à cette sourate et ce niveau Tahfiz'; end if;
  select * into v_type from public.assessment_types where id = p_assessment_type_id;
  if not found or v_type.school_id <> v_school or not v_type.is_active then
    raise exception 'Type d’évaluation invalide ou inactif';
  end if;
  if p_max_score is null or p_max_score <= 0 then raise exception 'Barème maximum invalide'; end if;
  if not exists (
    select 1 from public.student_tahfiz p
    join public.students st on st.id = p.student_id and st.school_id = v_school
    where p.school_id = v_school and p.tahfiz_level_id = v_level.id
      and p.status in ('active', 'paused', 'completed') and app.can_access_student(st.id)
  ) then raise exception 'Aucun élève actif n’est affecté à ce niveau Tahfiz'; end if;

  insert into public.tahfiz_class_assessments(
    school_id, school_year_id, period_id, class_id, tahfiz_level_id, surah_id,
    teacher_id, assessment_type_id, evaluation_date, max_score, created_by
  ) values (
    v_school, v_year.id, v_period.id, null, v_level.id, p_surah_id,
    v_teacher.id, v_type.id, p_evaluation_date, p_max_score, auth.uid()
  ) returning id into v_id;
  insert into public.tahfiz_sessions(
    school_id, student_id, session_date, session_type, surah_id, score, teacher_id,
    attendance_status, is_published, class_assessment_id, max_score
  )
  select v_school, p.student_id, p_evaluation_date, 'evaluation', p_surah_id,
    null, v_teacher.id, 'present', false, v_id, p_max_score
  from public.student_tahfiz p
  join public.students st on st.id = p.student_id and st.school_id = v_school
  where p.school_id = v_school and p.tahfiz_level_id = v_level.id
    and p.status in ('active', 'paused', 'completed') and app.can_access_student(st.id);
  return v_id;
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
  v_subject public.wushu_subjects%rowtype;
  v_teacher public.employees%rowtype;
  v_type public.assessment_types%rowtype;
  v_id uuid;
begin
  select u.school_id into v_school from public.users u
  where u.id = auth.uid() and u.status = 'active'::app.user_status;
  if v_school is null or not (app.has_permission('wushu.manage', v_school) or app.is_super_admin()) then
    raise exception 'Accès à la création des évaluations Wushu refusé';
  end if;
  select * into v_year from public.school_years where id = p_school_year_id;
  if not found or v_year.school_id <> v_school then raise exception 'Année scolaire invalide'; end if;
  select * into v_period from public.academic_periods where id = p_period_id;
  if not found or v_period.school_year_id <> v_year.id then raise exception 'Période et année scolaire incompatibles'; end if;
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
  if p_skill_area is null or length(btrim(p_skill_area)) not between 1 and 160 then
    raise exception 'La matière Wushu est obligatoire';
  end if;
  select * into v_subject from public.wushu_subjects
  where school_id = v_school and is_active and lower(trim(name)) = lower(trim(p_skill_area));
  if not found then raise exception 'Matière Wushu invalide ou inactive'; end if;
  select * into v_teacher from public.employees
  where id = p_teacher_id and school_id = v_school and status = 'active';
  if not found or not exists (
    select 1 from public.wushu_group_subject_teacher_assignments a
    where a.school_id = v_school and a.group_id = v_group.id
      and a.subject_id = v_subject.id and a.teacher_id = v_teacher.id and a.is_active
  ) then raise exception 'Le coach n’est pas affecté à cette matière et ce groupe Wushu'; end if;
  select * into v_type from public.assessment_types where id = p_assessment_type_id;
  if not found or v_type.school_id <> v_school or not v_type.is_active then
    raise exception 'Type d’évaluation invalide ou inactif';
  end if;
  if p_max_score is null or p_max_score <= 0 then raise exception 'Barème maximum invalide'; end if;
  if exists (
    select 1 from public.student_wushu sw
    join public.students st on st.id = sw.student_id and st.school_id = v_school
    where sw.school_id = v_school and sw.group_id = v_group.id
      and sw.status in ('active', 'completed')
      and st.education_stage is not null
      and not app.can_access_education_stage(v_school, st.education_stage)
      and not app.can_access_student(st.id)
  ) then raise exception 'Le groupe contient des élèves hors du cycle autorisé'; end if;

  insert into public.wushu_class_assessments(
    school_id, school_year_id, period_id, group_id, skill_area, teacher_id,
    assessment_type_id, evaluation_date, max_score, created_by
  ) values (
    v_school, v_year.id, v_period.id, v_group.id, v_subject.name, v_teacher.id,
    v_type.id, p_evaluation_date, p_max_score, auth.uid()
  ) returning id into v_id;
  insert into public.wushu_evaluations(
    school_id, student_id, evaluation_date, evaluation_type, max_score,
    skill_area, evaluator_id, class_assessment_id
  )
  select v_school, sw.student_id, p_evaluation_date, v_type.name, p_max_score,
    v_subject.name, v_teacher.id, v_id
  from public.student_wushu sw
  where sw.school_id = v_school and sw.group_id = v_group.id
    and sw.status in ('active', 'completed');
  return v_id;
end;
$$;

revoke all on function public.create_arabic_subject(text,text,numeric,text) from public, anon;
revoke all on function public.create_wushu_subject(text,text) from public, anon;
revoke all on function public.set_arabic_subject_active(uuid,boolean) from public, anon;
revoke all on function public.set_wushu_subject_active(uuid,boolean) from public, anon;
revoke all on function public.assign_arabic_level_subject_teacher(uuid,uuid,uuid) from public, anon;
revoke all on function public.set_arabic_level_subject_teacher_assignment_active(uuid,boolean) from public, anon;
revoke all on function public.assign_tahfiz_level_surah_teacher(uuid,smallint,uuid) from public, anon;
revoke all on function public.set_tahfiz_level_surah_teacher_assignment_active(uuid,boolean) from public, anon;
revoke all on function public.assign_wushu_group_subject_teacher(uuid,uuid,uuid) from public, anon;
revoke all on function public.set_wushu_group_subject_teacher_assignment_active(uuid,boolean) from public, anon;
grant execute on function public.create_arabic_subject(text,text,numeric,text) to authenticated;
grant execute on function public.create_wushu_subject(text,text) to authenticated;
grant execute on function public.set_arabic_subject_active(uuid,boolean) to authenticated;
grant execute on function public.set_wushu_subject_active(uuid,boolean) to authenticated;
grant execute on function public.assign_arabic_level_subject_teacher(uuid,uuid,uuid) to authenticated;
grant execute on function public.set_arabic_level_subject_teacher_assignment_active(uuid,boolean) to authenticated;
grant execute on function public.assign_tahfiz_level_surah_teacher(uuid,smallint,uuid) to authenticated;
grant execute on function public.set_tahfiz_level_surah_teacher_assignment_active(uuid,boolean) to authenticated;
grant execute on function public.assign_wushu_group_subject_teacher(uuid,uuid,uuid) to authenticated;
grant execute on function public.set_wushu_group_subject_teacher_assignment_active(uuid,boolean) to authenticated;

commit;
