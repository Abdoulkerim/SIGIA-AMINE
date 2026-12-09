begin;
select plan(1);

DO $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'arabic_class_assessments'
      and column_name = 'arabic_level_id'
  ) then raise exception 'arabic_class_assessments.arabic_level_id manquant'; end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'tahfiz_class_assessments'
      and column_name = 'tahfiz_level_id'
  ) then raise exception 'tahfiz_class_assessments.tahfiz_level_id manquant'; end if;
  if to_regprocedure('public.get_arabic_level_assessment_form_options()') is null then
    raise exception 'RPC options évaluations par niveau Arabe manquante';
  end if;
  if to_regprocedure('public.get_tahfiz_level_assessment_form_options()') is null then
    raise exception 'RPC options évaluations par niveau Tahfiz manquante';
  end if;
  if position(
    'l.education_stage is null or app.can_access_education_stage'
    in lower(pg_get_functiondef('public.get_tahfiz_level_assessment_form_options()'::regprocedure))
  ) = 0 then
    raise exception 'Les niveaux Tahfiz sans cycle ne sont pas inclus dans les options';
  end if;
  if to_regprocedure('public.create_arabic_level_assessment(uuid,uuid,uuid,uuid,uuid,uuid,date,numeric)') is null then
    raise exception 'RPC création évaluations par niveau Arabe manquante';
  end if;
  if to_regprocedure('public.create_tahfiz_level_assessment(uuid,uuid,uuid,smallint,uuid,uuid,date,numeric)') is null then
    raise exception 'RPC création évaluations par niveau Tahfiz manquante';
  end if;
  if has_function_privilege(
    'authenticated',
    'public.create_arabic_class_assessment(uuid,uuid,uuid,uuid,uuid,uuid,date,numeric)',
    'execute'
  ) then raise exception 'Ancienne RPC de création Arabe encore accessible'; end if;
  if has_function_privilege(
    'authenticated',
    'public.create_tahfiz_class_assessment(uuid,uuid,uuid,smallint,uuid,uuid,date,numeric)',
    'execute'
  ) then raise exception 'Ancienne RPC de création Tahfiz encore accessible'; end if;
end $$;

select pass('Specialized assessments use the configured levels and responsible teachers');
select * from finish();
rollback;
