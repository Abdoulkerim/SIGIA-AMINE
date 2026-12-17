begin;

-- Existing assignments should carry the cycle of their class. Populate only
-- missing values so the teacher assignment RLS check does not need to walk
-- class enrollments for every row in the list.
update public.teacher_assignments ta
set education_stage = c.education_stage
from public.classes c
where c.id = ta.class_id
  and ta.education_stage is null
  and c.education_stage is not null;

-- For this table the assignment cycle is authoritative. Requiring it directly
-- avoids the expensive class/student fallback used by the general class policy.
drop policy if exists education_stage_boundary on public.teacher_assignments;
create policy education_stage_boundary
on public.teacher_assignments
as restrictive
for all
to authenticated
using (app.can_access_education_stage(school_id, education_stage))
with check (app.can_access_education_stage(school_id, education_stage));

create index if not exists idx_teacher_assignments_school_stage_list
  on public.teacher_assignments (school_id, education_stage, school_year_id desc, id asc);

commit;
