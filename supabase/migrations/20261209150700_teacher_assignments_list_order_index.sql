begin;

create index if not exists idx_teacher_assignments_school_list_order
  on public.teacher_assignments (school_id, school_year_id desc, id asc);

commit;
