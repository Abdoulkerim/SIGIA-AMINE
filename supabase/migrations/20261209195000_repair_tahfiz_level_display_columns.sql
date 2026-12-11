begin;

alter table public.tahfiz_levels
  add column if not exists name_fr text;

alter table public.student_tahfiz
  add column if not exists arabic_full_name text;

notify pgrst, 'reload schema';
commit;
