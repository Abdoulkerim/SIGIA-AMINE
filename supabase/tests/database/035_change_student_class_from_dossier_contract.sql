begin;

select plan(10);

select ok(
  to_regprocedure('public.change_student_class_from_dossier(uuid,uuid,uuid)') is not null,
  'public student class change RPC exists'
);

select ok(
  to_regprocedure('app.change_student_class_from_dossier(uuid,uuid,uuid)') is not null,
  'internal app student class change function exists'
);

select ok(
  (
    select not prosecdef
    from pg_proc
    where oid = 'public.change_student_class_from_dossier(uuid,uuid,uuid)'::regprocedure
  ),
  'public RPC wrapper uses SECURITY INVOKER'
);

select ok(
  (
    select prosecdef
    from pg_proc
    where oid = 'app.change_student_class_from_dossier(uuid,uuid,uuid)'::regprocedure
  ),
  'internal function uses SECURITY DEFINER'
);

select ok(
  exists (
    select 1
    from pg_proc p
    cross join lateral unnest(coalesce(p.proconfig, array[]::text[])) cfg(setting)
    where p.oid = 'app.change_student_class_from_dossier(uuid,uuid,uuid)'::regprocedure
      and setting = 'search_path=""'
  ),
  'internal function uses an empty search_path'
);

select ok(
  not has_function_privilege('anon', 'public.change_student_class_from_dossier(uuid,uuid,uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.change_student_class_from_dossier(uuid,uuid,uuid)', 'execute'),
  'only authenticated users can execute the public RPC'
);

select ok(
  not has_function_privilege('anon', 'app.change_student_class_from_dossier(uuid,uuid,uuid)', 'execute')
  and has_function_privilege('authenticated', 'app.change_student_class_from_dossier(uuid,uuid,uuid)', 'execute'),
  'only authenticated users can execute the internal function'
);

select ok(
  position('auth.uid() is null' in lower(pg_get_functiondef('app.change_student_class_from_dossier(uuid,uuid,uuid)'::regprocedure))) > 0
  and position('app.has_permission(''students.manage''' in lower(pg_get_functiondef('app.change_student_class_from_dossier(uuid,uuid,uuid)'::regprocedure))) > 0
  and position('app.is_super_admin()' in lower(pg_get_functiondef('app.change_student_class_from_dossier(uuid,uuid,uuid)'::regprocedure))) > 0,
  'internal function checks authentication and student management permission'
);

select ok(
  position('v_enrollment.status not in (''pending'', ''approved'', ''enrolled'')' in lower(pg_get_functiondef('app.change_student_class_from_dossier(uuid,uuid,uuid)'::regprocedure))) > 0
  and position('school_id = v_enrollment.school_id' in lower(pg_get_functiondef('app.change_student_class_from_dossier(uuid,uuid,uuid)'::regprocedure))) > 0
  and position('school_year_id = v_enrollment.school_year_id' in lower(pg_get_functiondef('app.change_student_class_from_dossier(uuid,uuid,uuid)'::regprocedure))) > 0
  and position('requested_level_id = v_class.level_id' in lower(pg_get_functiondef('app.change_student_class_from_dossier(uuid,uuid,uuid)'::regprocedure))) > 0,
  'class change validates enrollment status, school, school year and requested level'
);

select ok(
  position('app.change_student_class_from_dossier(p_student_id, p_enrollment_id, p_class_id)' in lower(pg_get_functiondef('public.change_student_class_from_dossier(uuid,uuid,uuid)'::regprocedure))) > 0,
  'public RPC wrapper delegates to the secured internal function'
);

select * from finish();

rollback;