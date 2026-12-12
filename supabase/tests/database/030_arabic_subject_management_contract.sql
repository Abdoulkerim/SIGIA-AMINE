begin;
select plan(4);

select ok(
  position(
    'app.has_permission(''arabic.manage'', v_school)'
    in pg_get_functiondef('public.update_arabic_subject(uuid,text,text,numeric,text)'::regprocedure)
  ) > 0
  and position(
    's.domain = ''arabe'''
    in pg_get_functiondef('public.update_arabic_subject(uuid,text,text,numeric,text)'::regprocedure)
  ) > 0,
  'updating a subject requires Arabic management permission and the Arabic domain'
);

select ok(
  position(
    'foreign_key_violation'
    in pg_get_functiondef('public.delete_arabic_subject(uuid)'::regprocedure)
  ) > 0
  and position(
    'public.subject_class_assignments'
    in pg_get_functiondef('public.delete_arabic_subject(uuid)'::regprocedure)
  ) > 0
  and position(
    's.domain = ''arabe'''
    in pg_get_functiondef('public.delete_arabic_subject(uuid)'::regprocedure)
  ) > 0,
  'deleting a subject is school-scoped, domain-scoped, and blocked while referenced'
);

select ok(
  not has_function_privilege('anon', 'public.update_arabic_subject(uuid,text,text,numeric,text)', 'execute')
  and has_function_privilege('authenticated', 'public.update_arabic_subject(uuid,text,text,numeric,text)', 'execute'),
  'only authenticated users can execute the subject update RPC'
);

select ok(
  not has_function_privilege('anon', 'public.delete_arabic_subject(uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.delete_arabic_subject(uuid)', 'execute'),
  'only authenticated users can execute the subject delete RPC'
);

select * from finish();
rollback;
