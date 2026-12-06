begin;
select plan(1);

DO $$
begin
  if to_regclass('public.tahfiz_class_assessments') is null then raise exception 'tahfiz_class_assessments manquant'; end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'tahfiz_sessions'
      and column_name = 'class_assessment_id'
  ) then raise exception 'tahfiz_sessions.class_assessment_id manquant'; end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'tahfiz_sessions'
      and column_name = 'max_score'
  ) then raise exception 'tahfiz_sessions.max_score manquant'; end if;
  if to_regprocedure('public.get_tahfiz_class_assessment_form_options()') is null then raise exception 'RPC options évaluations Tahfiz manquante'; end if;
  if to_regprocedure('public.get_tahfiz_class_assessments()') is null then raise exception 'RPC liste évaluations Tahfiz manquante'; end if;
  if to_regprocedure('public.create_tahfiz_class_assessment(uuid,uuid,uuid,smallint,uuid,uuid,date,numeric)') is null then raise exception 'RPC création évaluations Tahfiz manquante'; end if;
  if to_regprocedure('public.get_tahfiz_class_assessment_grade_sheet(uuid)') is null then raise exception 'RPC feuille de notes Tahfiz manquante'; end if;
  if to_regprocedure('public.save_tahfiz_class_assessment_grades(uuid,jsonb)') is null then raise exception 'RPC enregistrement notes Tahfiz manquante'; end if;
  if to_regprocedure('public.publish_tahfiz_class_assessment(uuid)') is null then raise exception 'RPC publication évaluations Tahfiz manquante'; end if;
end $$;

DO $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'tahfiz_class_assessments'
      and policyname = 'tahfiz_class_assessments_manage'
  ) then raise exception 'RLS tahfiz_class_assessments_manage manquante'; end if;
end $$;

select pass('Tahfiz class assessment workflow contract');
select * from finish();
rollback;
