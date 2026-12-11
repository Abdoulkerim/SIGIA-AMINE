begin;
select plan(1);

do $$
begin
  if to_regprocedure('public.get_arabic_level_assessment_form_options()') is null
    or to_regprocedure('public.get_arabic_subject_catalog()') is null
    or to_regprocedure('public.create_arabic_subject(text,text,numeric,text)') is null
    or to_regprocedure('public.set_arabic_subject_active(uuid,boolean)') is null then
    raise exception 'RPC du catalogue des matières Arabe manquante';
  end if;
  if has_function_privilege('anon', 'public.get_arabic_subject_catalog()', 'execute')
    or not has_function_privilege('authenticated', 'public.get_arabic_subject_catalog()', 'execute')
    or has_function_privilege('anon', 'public.get_arabic_level_assessment_form_options()', 'execute')
    or not has_function_privilege('authenticated', 'public.get_arabic_level_assessment_form_options()', 'execute')
    or has_function_privilege('anon', 'public.create_arabic_subject(text,text,numeric,text)', 'execute')
    or not has_function_privilege('authenticated', 'public.create_arabic_subject(text,text,numeric,text)', 'execute')
    or has_function_privilege('anon', 'public.set_arabic_subject_active(uuid,boolean)', 'execute')
    or not has_function_privilege('authenticated', 'public.set_arabic_subject_active(uuid,boolean)', 'execute') then
    raise exception 'Privilèges RPC du catalogue Arabe incorrects';
  end if;
end
$$;

select pass('Arabic subject catalog RPCs are available only to authenticated users');
select * from finish();
rollback;
