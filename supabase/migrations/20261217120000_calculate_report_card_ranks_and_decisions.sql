begin;

create or replace function public.recalculate_class_report_card_rankings(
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
  v_updated integer := 0;
begin
  select u.school_id into v_user_school
  from public.users u
  where u.id = (select auth.uid()) and u.status = 'active';
  if v_user_school is null then raise exception 'SCHOOL_CONTEXT_REQUIRED'; end if;
  if not app.is_super_admin() and not app.has_permission('report_cards.generate', v_user_school) then
    raise exception 'PERMISSION_REQUIRED: report_cards.generate';
  end if;

  select * into v_class from public.classes c
  where c.id = p_class_id and c.school_id = v_user_school;
  if not found then raise exception 'CLASS_NOT_FOUND_OR_FORBIDDEN'; end if;
  if not app.can_access_education_stage(
  v_user_school,
  v_class.education_stage
) then
  raise exception 'FORBIDDEN_EDUCATION_STAGE';
end if;
  select * into v_period from public.academic_periods p
  where p.id = p_period_id and p.school_year_id = v_class.school_year_id;
  if not found then raise exception 'PERIOD_YEAR_MISMATCH'; end if;

  perform set_config('app.class_period_closing', 'on', true);

  with subject_averages as (
  select
    e.student_id,
    assignment.subject_id,
    coalesce(
      assignment.coefficient_override,
      subject.coefficient
    ) as coefficient,
    round(avg(g.normalized_score), 2) as average
  from public.enrollments e
  join public.subject_class_assignments assignment
    on assignment.school_id = v_user_school
    and assignment.school_year_id = v_class.school_year_id
    and assignment.class_id = p_class_id
    and assignment.is_active = true
  join public.subjects subject
    on subject.id = assignment.subject_id
    and subject.school_id = v_user_school
    and subject.is_active = true
  join public.assessments a
    on a.school_id = v_user_school
    and a.school_year_id = v_class.school_year_id
    and a.class_id = p_class_id
    and a.period_id = p_period_id
    and a.subject_id = assignment.subject_id
    and a.is_published = true
  join public.grades g
    on g.assessment_id = a.id
    and g.student_id = e.student_id
  where e.school_id = v_user_school
    and e.school_year_id = v_class.school_year_id
    and e.class_id = p_class_id
    and e.status = 'enrolled'
  group by
    e.student_id,
    assignment.subject_id,
    coalesce(
      assignment.coefficient_override,
      subject.coefficient
    )
),
  class_averages as (
    select student_id, round(sum(average * coefficient) / nullif(sum(coefficient), 0), 2) as average
    from subject_averages
    group by student_id
  ),
  ranked_class as (
    select student_id, average,
      rank() over (order by average desc nulls last) as class_rank
    from class_averages
  )
  update public.report_cards rc
  set general_average = ranked_class.average,
      rank = ranked_class.class_rank,
      decision = case when ranked_class.average >= 10 then 'Admis(e)' else 'À reprendre' end,
      updated_at = now()
  from ranked_class
  where rc.school_id = v_user_school and rc.class_id = p_class_id
    and rc.school_year_id = v_class.school_year_id and rc.period_id = p_period_id
    and rc.student_id = ranked_class.student_id and rc.status = 'draft';

  get diagnostics v_updated = row_count;

  with subject_averages as (
    select e.student_id, assignment.subject_id,
      round(avg(g.normalized_score), 2) as average
    from public.enrollments e
    join public.subject_class_assignments assignment
      on assignment.school_id = v_user_school
      and assignment.school_year_id = v_class.school_year_id
      and assignment.class_id = p_class_id and assignment.is_active = true
    join public.assessments a
      on a.school_id = v_user_school and a.school_year_id = v_class.school_year_id
      and a.class_id = p_class_id and a.period_id = p_period_id
      and a.subject_id = assignment.subject_id and a.is_published = true
    join public.grades g on g.assessment_id = a.id and g.student_id = e.student_id
    where e.school_id = v_user_school and e.school_year_id = v_class.school_year_id
      and e.class_id = p_class_id and e.status = 'enrolled'
    group by e.student_id, assignment.subject_id
  ),
  ranked_subjects as (
    select student_id, subject_id,
      rank() over (partition by subject_id order by average desc nulls last) as subject_rank
    from subject_averages
  )
  update public.report_card_items rci
  set rank = ranked_subjects.subject_rank
  from public.report_cards rc, ranked_subjects
  where rci.report_card_id = rc.id and rc.student_id = ranked_subjects.student_id
    and rci.subject_id = ranked_subjects.subject_id
    and rc.school_id = v_user_school and rc.class_id = p_class_id
    and rc.school_year_id = v_class.school_year_id and rc.period_id = p_period_id
    and rc.status = 'draft';

  return v_updated;
end;
$$;

revoke all on function public.recalculate_class_report_card_rankings(uuid, uuid) from public, anon;
grant execute on function public.recalculate_class_report_card_rankings(uuid, uuid) to authenticated;

notify pgrst, 'reload schema';

commit;
