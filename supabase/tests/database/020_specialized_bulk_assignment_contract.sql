begin;
select plan(1);

DO $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'tahfiz_levels'
      and column_name = 'name_fr'
  ) then raise exception 'tahfiz_levels.name_fr manquant'; end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'student_tahfiz'
      and column_name = 'arabic_full_name'
  ) then raise exception 'student_tahfiz.arabic_full_name manquant'; end if;
  if to_regprocedure('public.create_tahfiz_level(text,text,text,integer,text)') is null then raise exception 'RPC create_tahfiz_level bilingue manquante'; end if;
  if to_regprocedure('public.update_tahfiz_level(uuid,text,text,text,integer,text,boolean)') is null then raise exception 'RPC update_tahfiz_level bilingue manquante'; end if;
  if to_regprocedure('public.delete_tahfiz_level(uuid)') is null then raise exception 'RPC delete_tahfiz_level manquante'; end if;
  if to_regprocedure('public.save_student_tahfiz_profile(uuid,uuid,uuid,date,text,text,text)') is null then raise exception 'RPC save_student_tahfiz_profile manquante'; end if;
  if to_regprocedure('public.bulk_assign_specialized_students(text,uuid[],uuid,uuid)') is null then raise exception 'RPC bulk_assign_specialized_students manquante'; end if;
end $$;

select pass('Specialized bilingual levels and bulk assignment contract');
select * from finish();
rollback;
