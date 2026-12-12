begin;
select plan(4);

select ok(
  exists (
    select 1
    from public.role_permissions rp
    join public.roles r on r.id = rp.role_id
    join public.permissions p on p.id = rp.permission_id
    where r.code = 'direction' and p.code = 'students.manage'
  )
  and exists (
    select 1
    from public.role_permissions rp
    join public.roles r on r.id = rp.role_id
    join public.permissions p on p.id = rp.permission_id
    where r.code = 'academic_director' and p.code = 'students.manage'
  )
  and exists (
    select 1
    from public.role_permissions rp
    join public.roles r on r.id = rp.role_id
    join public.permissions p on p.id = rp.permission_id
    where r.code = 'it_admin' and p.code = 'students.manage'
  ),
  'direction, academic directors, and IT administrators can manage student dossiers'
);

select ok(
  position('public.user_permission_overrides' in pg_get_functiondef('app.has_permission(text,uuid)'::regprocedure)) > 0
  and position('r.code = ''it_admin''' in pg_get_functiondef('app.has_permission(text,uuid)'::regprocedure)) > 0,
  'permission overrides and scoped IT-admin access are retained'
);

select ok(
  position('app.has_permission(''students.manage'', s.school_id)' in pg_get_functiondef('public.can_manage_student_dossier(uuid)'::regprocedure)) > 0,
  'the dossier capability check is evaluated against the student school'
);

select ok(
  not has_function_privilege('anon', 'public.can_manage_student_dossier(uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.can_manage_student_dossier(uuid)', 'execute'),
  'only authenticated users can execute the dossier capability check'
);

select * from finish();
rollback;
