begin;

create table if not exists public.class_period_closures (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  school_year_id uuid not null references public.school_years(id) on delete cascade,
  period_id uuid not null references public.academic_periods(id) on delete cascade,
  closed_by uuid references public.users(id) on delete set null,
  closed_at timestamptz not null default now(),
  unique (class_id, period_id)
);

create index if not exists idx_class_period_closures_school_period
  on public.class_period_closures (school_id, period_id, class_id);

alter table public.class_period_closures enable row level security;
drop policy if exists class_period_closures_select on public.class_period_closures;
create policy class_period_closures_select on public.class_period_closures
  for select to authenticated
  using (
    app.is_super_admin()
    or app.has_permission('report_cards.view', school_id)
    or app.has_permission('report_cards.generate', school_id)
    or app.has_permission('grades.publish', school_id)
  );
grant select on public.class_period_closures to authenticated;

create or replace function app.prevent_closed_class_grade_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_assessment_id uuid;
begin
  if tg_op <> 'INSERT' then
    v_assessment_id := old.assessment_id;
    if exists (
      select 1 from public.assessments a
      join public.class_period_closures cpc on cpc.class_id = a.class_id and cpc.period_id = a.period_id
      where a.id = v_assessment_id
    ) and pg_trigger_depth() = 1 then
      raise exception 'CLASS_PERIOD_CLOSED';
    end if;
  end if;
  if tg_op <> 'DELETE' then
    v_assessment_id := new.assessment_id;
    if exists (
      select 1 from public.assessments a
      join public.class_period_closures cpc on cpc.class_id = a.class_id and cpc.period_id = a.period_id
      where a.id = v_assessment_id
    ) then
      raise exception 'CLASS_PERIOD_CLOSED';
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists trg_prevent_closed_class_grade_changes on public.grades;
create trigger trg_prevent_closed_class_grade_changes
before insert or update or delete on public.grades
for each row execute function app.prevent_closed_class_grade_changes();

create or replace function app.prevent_closed_class_assessment_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.class_period_closures cpc
    where cpc.class_id = old.class_id and cpc.period_id = old.period_id
      and cpc.school_id = old.school_id
  ) and pg_trigger_depth() = 1 then
    raise exception 'CLASS_PERIOD_CLOSED';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists trg_prevent_closed_class_assessment_changes on public.assessments;
create trigger trg_prevent_closed_class_assessment_changes
before update or delete on public.assessments
for each row execute function app.prevent_closed_class_assessment_changes();

create or replace function app.prevent_closed_class_report_card_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_report_id uuid;
  v_class_id uuid;
  v_period_id uuid;
  v_school_id uuid;
begin
  if tg_table_name = 'report_cards' then
    v_report_id := old.id;
    v_class_id := old.class_id;
    v_period_id := old.period_id;
    v_school_id := old.school_id;
  else
    if tg_op = 'INSERT' then
      v_report_id := new.report_card_id;
    else
      v_report_id := old.report_card_id;
    end if;
    select rc.class_id, rc.period_id, rc.school_id
      into v_class_id, v_period_id, v_school_id
    from public.report_cards rc where rc.id = v_report_id;
  end if;

  if exists (
    select 1 from public.class_period_closures cpc
    where cpc.class_id = v_class_id and cpc.period_id = v_period_id
      and cpc.school_id = v_school_id
  ) and coalesce(current_setting('app.class_period_closing', true), '') <> 'on' then
    if tg_table_name = 'report_cards' and tg_op = 'UPDATE'
      and old.status <> 'published' and new.status = 'published' then
      if (to_jsonb(new) - 'status' - 'published_at' - 'updated_at')
        is not distinct from (to_jsonb(old) - 'status' - 'published_at' - 'updated_at') then
        return new;
      end if;
    end if;
    raise exception 'CLASS_PERIOD_CLOSED';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists trg_prevent_closed_class_report_card_changes on public.report_cards;
create trigger trg_prevent_closed_class_report_card_changes
before update or delete on public.report_cards
for each row execute function app.prevent_closed_class_report_card_changes();

drop trigger if exists trg_prevent_closed_class_report_card_item_changes on public.report_card_items;
create trigger trg_prevent_closed_class_report_card_item_changes
before insert or update or delete on public.report_card_items
for each row execute function app.prevent_closed_class_report_card_changes();

create or replace function public.close_class_period_and_generate_report_cards(
  p_class_id uuid,
  p_period_id uuid
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_school uuid;
  v_class public.classes%rowtype;
  v_period public.academic_periods%rowtype;
  v_student_id uuid;
  v_count integer := 0;
begin
  select u.school_id into v_user_school
  from public.users u
  where u.id = (select auth.uid()) and u.status = 'active';
  if v_user_school is null then raise exception 'SCHOOL_CONTEXT_REQUIRED'; end if;
  if not app.is_super_admin() and not app.has_permission('report_cards.generate', v_user_school) then
    raise exception 'PERMISSION_REQUIRED: report_cards.generate';
  end if;

  select * into v_class from public.classes c where c.id = p_class_id for update;
  if not found or v_class.school_id <> v_user_school then raise exception 'CLASS_NOT_FOUND_OR_FORBIDDEN'; end if;
  select * into v_period from public.academic_periods p where p.id = p_period_id;
  if not found or v_period.school_year_id <> v_class.school_year_id then raise exception 'PERIOD_YEAR_MISMATCH'; end if;

  if exists (
    select 1 from public.assessments a
    where a.school_id = v_user_school and a.class_id = p_class_id
      and a.school_year_id = v_class.school_year_id and a.period_id = p_period_id
      and not a.is_published
  ) then raise exception 'CLASS_HAS_UNPUBLISHED_ASSESSMENTS'; end if;

  if not exists (
    select 1 from public.enrollments e
    where e.school_id = v_user_school and e.school_year_id = v_class.school_year_id
      and e.class_id = p_class_id and e.status = 'enrolled'
  ) then raise exception 'CLASS_HAS_NO_ENROLLED_STUDENTS'; end if;

  if exists (
    select 1 from public.enrollments e
    where e.school_id = v_user_school and e.school_year_id = v_class.school_year_id
      and e.class_id = p_class_id and e.status = 'enrolled'
      and not exists (
        select 1 from public.grades g
        join public.assessments a on a.id = g.assessment_id
        where g.student_id = e.student_id and a.class_id = p_class_id
          and a.school_year_id = v_class.school_year_id and a.period_id = p_period_id
          and a.is_published = true
      )
  ) then raise exception 'CLASS_STUDENTS_WITHOUT_PUBLISHED_GRADES'; end if;

  if exists (
    select 1 from public.report_cards rc
    where rc.class_id = p_class_id and rc.period_id = p_period_id
      and rc.status = 'published'
  ) then raise exception 'CLASS_HAS_PUBLISHED_REPORT_CARDS'; end if;

  perform set_config('app.class_period_closing', 'on', true);
  insert into public.class_period_closures(school_id, class_id, school_year_id, period_id, closed_by)
  values (v_user_school, p_class_id, v_class.school_year_id, p_period_id, (select auth.uid()))
  on conflict (class_id, period_id) do nothing;

  for v_student_id in
    select distinct e.student_id
    from public.enrollments e
    where e.school_id = v_user_school and e.school_year_id = v_class.school_year_id
      and e.class_id = p_class_id and e.status = 'enrolled'
    order by e.student_id
  loop
    perform public.generate_report_card_draft(v_student_id, v_class.school_year_id, p_period_id);
    v_count := v_count + 1;
  end loop;

  with ranked as (
    select rc.id, rank() over (order by rc.general_average desc nulls last) as class_rank
    from public.report_cards rc
    where rc.school_id = v_user_school and rc.class_id = p_class_id
      and rc.school_year_id = v_class.school_year_id and rc.period_id = p_period_id
  )
  update public.report_cards rc set rank = ranked.class_rank
  from ranked where rc.id = ranked.id;

  with ranked_items as (
    select rci.id,
      rank() over (partition by rci.subject_id order by rci.average desc nulls last) as subject_rank
    from public.report_card_items rci
    join public.report_cards rc on rc.id = rci.report_card_id
    where rc.school_id = v_user_school and rc.class_id = p_class_id
      and rc.school_year_id = v_class.school_year_id and rc.period_id = p_period_id
  )
  update public.report_card_items rci set rank = ranked_items.subject_rank
  from ranked_items where rci.id = ranked_items.id;

  return v_count;
end;
$$;

revoke all on function public.close_class_period_and_generate_report_cards(uuid, uuid) from public, anon;
grant execute on function public.close_class_period_and_generate_report_cards(uuid, uuid) to authenticated;

create or replace function public.publish_report_card(p_report_card_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_report public.report_cards%rowtype;
  v_period_closed boolean;
  v_class_period_closed boolean;
begin
  select * into v_report from public.report_cards where id = p_report_card_id for update;
  if not found then raise exception 'REPORT_CARD_NOT_FOUND'; end if;
  if not app.is_super_admin() and not app.has_permission('report_cards.publish', v_report.school_id) then
    raise exception 'PERMISSION_REQUIRED: report_cards.publish';
  end if;
  if v_report.status = 'published' then return; end if;
  if not exists (select 1 from public.report_card_items where report_card_id = v_report.id) then
    raise exception 'REPORT_CARD_HAS_NO_ITEMS';
  end if;
  select is_closed into v_period_closed from public.academic_periods where id = v_report.period_id;
  select exists (
    select 1 from public.class_period_closures cpc
    where cpc.class_id = v_report.class_id and cpc.period_id = v_report.period_id
      and cpc.school_id = v_report.school_id
  ) into v_class_period_closed;
  if not coalesce(v_period_closed, false) and not v_class_period_closed then
    raise exception 'PERIOD_OR_CLASS_MUST_BE_CLOSED_BEFORE_REPORT_CARD_PUBLISH';
  end if;
  update public.report_cards
  set status = 'published', published_at = now(), updated_at = now()
  where id = p_report_card_id;
end;
$$;

revoke all on function public.publish_report_card(uuid) from public, anon;
grant execute on function public.publish_report_card(uuid) to authenticated;

notify pgrst, 'reload schema';

commit;
