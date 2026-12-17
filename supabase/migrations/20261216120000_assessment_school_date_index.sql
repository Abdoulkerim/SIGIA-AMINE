-- Keep the school scoped assessment list fast while preserving its full history.
create index if not exists idx_assessments_school_date
  on public.assessments (school_id, assessment_date desc);

notify pgrst, 'reload schema';
