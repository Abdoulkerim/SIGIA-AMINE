begin;

create index if not exists idx_enrollments_school_enrollment_date
  on public.enrollments (school_id, enrollment_date desc, id);

commit;
