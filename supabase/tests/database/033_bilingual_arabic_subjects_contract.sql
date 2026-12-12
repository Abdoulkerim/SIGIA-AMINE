begin;
select plan(5);

select has_column('public', 'subjects', 'name_fr', 'subjects has a French name');
select has_column('public', 'subjects', 'name_ar', 'subjects has an Arabic name');

select ok(
  to_regprocedure('public.create_arabic_subject_bilingual(text,text,text,numeric,text)') is not null
  and to_regprocedure('public.update_arabic_subject_bilingual(uuid,text,text,text,numeric,text)') is not null,
  'bilingual create and update RPCs exist'
);

select ok(
  not has_function_privilege('anon', 'public.create_arabic_subject_bilingual(text,text,text,numeric,text)', 'execute')
  and has_function_privilege('authenticated', 'public.create_arabic_subject_bilingual(text,text,text,numeric,text)', 'execute')
  and not has_function_privilege('anon', 'public.update_arabic_subject_bilingual(uuid,text,text,text,numeric,text)', 'execute')
  and has_function_privilege('authenticated', 'public.update_arabic_subject_bilingual(uuid,text,text,text,numeric,text)', 'execute'),
  'bilingual RPCs are restricted to authenticated users'
);

select ok(
  position('s.name_fr' in pg_get_functiondef('public.get_arabic_subject_catalog()'::regprocedure)) > 0
  and position('s.name_ar' in pg_get_functiondef('public.get_arabic_subject_catalog()'::regprocedure)) > 0,
  'catalogue RPC returns both French and Arabic names'
);

select * from finish();
rollback;
