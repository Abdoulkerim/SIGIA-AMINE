begin;
select plan(3);

select ok(
  exists (
    select 1
    from public.roles r
    join public.role_permissions rp on rp.role_id = r.id
    join public.permissions p on p.id = rp.permission_id
    where r.code = 'it_admin'
      and p.code = 'users.manage'
  ),
  'IT administrators retain the users.manage permission'
);

select ok(
  position(
    'p_code = ''users.manage'''
    in pg_get_functiondef('app.has_permission(text,uuid)'::regprocedure)
  ) > 0,
  'user management permission recognizes the IT administrator role'
);

select ok(
  position(
    'ur.school_id is null or ur.school_id = p_school_id'
    in pg_get_functiondef('app.has_permission(text,uuid)'::regprocedure)
  ) > 0,
  'IT administrator role remains limited to its school unless globally assigned'
);

select * from finish();
rollback;
