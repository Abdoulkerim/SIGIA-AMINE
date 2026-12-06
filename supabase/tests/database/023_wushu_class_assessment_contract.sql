begin;
select plan(1);

DO $$
declare
  v_create_signature text := 'public.create_wushu_class_assessment(uuid,uuid,uuid,text,uuid,uuid,date,numeric)';
begin
  if to_regclass('public.wushu_class_assessments') is null then
    raise exception 'wushu_class_assessments manquant';
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'wushu_evaluations'
      and column_name = 'class_assessment_id'
  ) then
    raise exception 'wushu_evaluations.class_assessment_id manquant';
  end if;
  if to_regprocedure('public.get_wushu_class_assessment_form_options()') is null then
    raise exception 'RPC options évaluations Wushu manquante';
  end if;
  if to_regprocedure('public.get_wushu_class_assessments()') is null then
    raise exception 'RPC liste évaluations Wushu manquante';
  end if;
  if to_regprocedure(v_create_signature) is null then
    raise exception 'RPC création évaluations Wushu manquante';
  end if;
  if to_regprocedure('public.get_wushu_class_assessment_grade_sheet(uuid)') is null then
    raise exception 'RPC feuille de notes Wushu manquante';
  end if;
  if to_regprocedure('public.save_wushu_class_assessment_grades(uuid,jsonb)') is null then
    raise exception 'RPC enregistrement notes Wushu manquante';
  end if;
  if to_regprocedure('public.publish_wushu_class_assessment(uuid)') is null then
    raise exception 'RPC publication évaluations Wushu manquante';
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'wushu_class_assessments'
      and policyname = 'wushu_class_assessments_manage'
  ) then
    raise exception 'RLS wushu_class_assessments_manage manquante';
  end if;
  if not has_function_privilege('authenticated', v_create_signature, 'EXECUTE') then
    raise exception 'L’utilisateur authentifié ne peut pas créer d’évaluation Wushu';
  end if;
  if has_function_privilege('anon', v_create_signature, 'EXECUTE') then
    raise exception 'L’accès anonyme à la création d’évaluations Wushu doit être révoqué';
  end if;
end $$;

select pass('Wushu class assessment workflow contract');
select * from finish();
rollback;
