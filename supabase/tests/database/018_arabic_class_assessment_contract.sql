begin;
select plan(1);

DO $$
begin
  if to_regclass('public.arabic_class_assessments') is null then raise exception 'arabic_class_assessments manquant'; end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'arabic_evaluations'
      and column_name = 'class_assessment_id'
  ) then raise exception 'arabic_evaluations.class_assessment_id manquant'; end if;
  if to_regprocedure('public.get_arabic_class_assessment_form_options()') is null then raise exception 'RPC options évaluations Arabe manquante'; end if;
  if to_regprocedure('public.get_arabic_class_assessments()') is null then raise exception 'RPC liste évaluations Arabe manquante'; end if;
  if to_regprocedure('public.create_arabic_class_assessment(uuid,uuid,uuid,uuid,uuid,uuid,date,numeric)') is null then raise exception 'RPC création évaluations Arabe manquante'; end if;
  if to_regprocedure('public.get_arabic_class_assessment_grade_sheet(uuid)') is null then raise exception 'RPC feuille de notes Arabe manquante'; end if;
  if to_regprocedure('public.save_arabic_class_assessment_grades(uuid,jsonb)') is null then raise exception 'RPC enregistrement notes Arabe manquante'; end if;
  if to_regprocedure('public.publish_arabic_class_assessment(uuid)') is null then raise exception 'RPC publication évaluations Arabe manquante'; end if;
end $$;

DO $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'arabic_class_assessments'
      and policyname = 'arabic_class_assessments_manage'
  ) then raise exception 'RLS arabic_class_assessments_manage manquante'; end if;
end $$;

select pass('Arabic class assessment workflow contract');
select * from finish();
rollback;
