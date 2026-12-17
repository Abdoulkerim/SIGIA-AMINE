begin;

-- Keep the cross cycle dossier permission separate from student visibility.
-- This predicate is used by restrictive education stage policies across the app.
create or replace function app.can_access_student(p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, app
as $$
  select exists (
    select 1
    from public.students s
    where s.id = p_student_id
      and (
        app.can_access_education_stage(s.school_id, s.education_stage)
        or app.is_parent_of_student(s.id)
        or app.is_self_student(s.id)
      )
  )
$$;

commit;
