begin;
select plan(5);

select ok(
  to_regprocedure('public.get_student_class_roster(uuid)') is not null,
  'student class roster RPC exists'
);

select ok(
  not has_function_privilege('anon', 'public.get_student_class_roster(uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.get_student_class_roster(uuid)', 'execute'),
  'only authenticated users can execute the roster RPC'
);

select ok(
  position('app.has_permission(''students.view''' in pg_get_functiondef('public.get_student_class_roster(uuid)'::regprocedure)) > 0
  and position('app.has_permission(''students.manage''' in pg_get_functiondef('public.get_student_class_roster(uuid)'::regprocedure)) > 0,
  'roster access is limited to users allowed to view or manage student records'
);

select ok(
  position('e.school_id = v_school_id' in pg_get_functiondef('public.get_student_class_roster(uuid)'::regprocedure)) > 0
  and position('e.school_year_id = p_school_year_id' in pg_get_functiondef('public.get_student_class_roster(uuid)'::regprocedure)) > 0,
  'roster is limited to the caller school and requested school year'
);

select ok(
  position('e.status in (''approved'', ''enrolled'')' in pg_get_functiondef('public.get_student_class_roster(uuid)'::regprocedure)) > 0,
  'approved and enrolled class assignments are included'
);

select * from finish();
rollback;
