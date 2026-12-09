begin;
select plan(1);

DO $$
begin
  if to_regclass('public.arabic_level_subject_teacher_assignments') is null
    or to_regclass('public.tahfiz_level_surah_teacher_assignments') is null
    or to_regclass('public.wushu_subjects') is null
    or to_regclass('public.wushu_group_subject_teacher_assignments') is null then
    raise exception 'Tables des matières/affectations spécialisées manquantes';
  end if;
  if to_regprocedure('public.create_arabic_subject(text,text,numeric,text)') is null
    or to_regprocedure('public.create_wushu_subject(text,text)') is null
    or to_regprocedure('public.assign_arabic_level_subject_teacher(uuid,uuid,uuid)') is null
    or to_regprocedure('public.assign_tahfiz_level_surah_teacher(uuid,smallint,uuid)') is null
    or to_regprocedure('public.assign_wushu_group_subject_teacher(uuid,uuid,uuid)') is null then
    raise exception 'RPC de gestion des matières/affectations spécialisées manquante';
  end if;
  if not has_function_privilege(
    'authenticated',
    'public.create_arabic_level_assessment(uuid,uuid,uuid,uuid,uuid,uuid,date,numeric)',
    'execute'
  ) or not has_function_privilege(
    'authenticated',
    'public.create_tahfiz_level_assessment(uuid,uuid,uuid,smallint,uuid,uuid,date,numeric)',
    'execute'
  ) or not has_function_privilege(
    'authenticated',
    'public.create_wushu_class_assessment(uuid,uuid,uuid,text,uuid,uuid,date,numeric)',
    'execute'
  ) then
    raise exception 'RPC de création d’évaluations spécialisées indisponible';
  end if;
  if has_table_privilege('authenticated', 'public.arabic_level_subject_teacher_assignments', 'insert')
    or has_table_privilege('authenticated', 'public.tahfiz_level_surah_teacher_assignments', 'insert')
    or has_table_privilege('authenticated', 'public.wushu_group_subject_teacher_assignments', 'insert') then
    raise exception 'Les affectations spécialisées doivent passer par les RPC autorisées';
  end if;
end
$$;

select pass('Specialized subject catalogs and teacher assignments are managed through authorized RPCs');
select * from finish();
rollback;
