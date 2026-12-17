begin;

-- Backfill the enrollment cycle from its student/class for legacy rows. New
-- enrollment writes already inherit this value through app.apply_education_stage.
update public.enrollments e
set education_stage = coalesce(
  s.education_stage,
  (select c.education_stage from public.classes c where c.id = e.class_id)
)
from public.students s
where s.id = e.student_id
  and e.education_stage is null
  and coalesce(s.education_stage, (select c.education_stage from public.classes c where c.id = e.class_id)) is not null;

-- Use the stored cycle directly instead of repeatedly traversing students,
-- classes and enrollments while listing enrollment rows and their relations.
drop policy if exists education_stage_boundary on public.enrollments;
create policy education_stage_boundary
on public.enrollments
as restrictive
for all
to authenticated
using (
  app.can_access_education_stage(school_id, education_stage)
  or app.is_parent_of_student(student_id)
  or app.is_self_student(student_id)
)
with check (
  app.can_access_education_stage(school_id, education_stage)
  or app.is_parent_of_student(student_id)
  or app.is_self_student(student_id)
);

create index if not exists idx_enrollments_school_stage_date
  on public.enrollments (school_id, education_stage, enrollment_date desc, id asc);

commit;
