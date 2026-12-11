begin;
select plan(7);

select ok(
  position(
    'ilike any (array[''%arabe%'', ''%arabic%'''
    in pg_get_functiondef('public.get_arabic_level_assessment_form_options()'::regprocedure)
  ) > 0,
  'Arabic assignment options only list Arabic-specialized teachers'
);

select ok(
  position(
    'app.has_permission(''arabic.manage'', v_school)'
    in pg_get_functiondef('public.get_arabic_teacher_candidates()'::regprocedure)
  ) > 0,
  'teacher candidates are restricted to Arabic managers'
);

select ok(
  position(
    'app.has_permission(''arabic.manage'', v_school)'
    in pg_get_functiondef('public.create_arabic_teacher(text,text,text,text,text,text)'::regprocedure)
  ) > 0,
  'creating an Arabic teacher requires Arabic management permission'
);

select ok(
  position(
    '''Enseignant Arabe'''
    in pg_get_functiondef('public.create_arabic_teacher(text,text,text,text,text,text)'::regprocedure)
  ) > 0,
  'new Arabic teachers receive an Arabic teacher profile'
);

select ok(
  position(
    'app.has_permission(''arabic.manage'', v_school)'
    in pg_get_functiondef('public.add_existing_arabic_teacher(uuid)'::regprocedure)
  ) > 0,
  'adding an existing teacher requires Arabic management permission'
);

select ok(
  position(
    'app.can_access_education_stage(v_school, v_stage)'
    in pg_get_functiondef('public.delete_arabic_level_subject_teacher_assignment(uuid)'::regprocedure)
  ) > 0,
  'deleting an Arabic assignment respects the manager education-stage scope'
);

select ok(
  position(
    'app.can_access_education_stage(v_school, v_stage)'
    in pg_get_functiondef('public.set_arabic_level_subject_teacher_assignment_active(uuid,boolean)'::regprocedure)
  ) > 0,
  'updating an Arabic assignment respects the manager education-stage scope'
);

select * from finish();
rollback;
