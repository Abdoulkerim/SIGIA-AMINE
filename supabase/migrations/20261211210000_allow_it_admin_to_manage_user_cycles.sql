begin;

create or replace function app.has_permission(p_code text, p_school_id uuid default null)
returns boolean
language sql
stable
security definer
set search_path = public, app
as $$
  select exists (
    select 1
    from public.users u
    where u.id = auth.uid()
      and u.status = 'active'::app.user_status
  )
  and (
    app.is_super_admin()
    or exists (
      select 1
      from public.user_roles ur
      join public.role_permissions rp on rp.role_id = ur.role_id
      join public.permissions p on p.id = rp.permission_id
      join public.users u on u.id = ur.user_id
      where ur.user_id = auth.uid()
        and ur.is_active
        and u.status = 'active'::app.user_status
        and p.code = p_code
        and (p_school_id is null or ur.school_id = p_school_id)
    )
    or (
      p_code = 'users.manage'
      and exists (
        select 1
        from public.user_roles ur
        join public.roles r on r.id = ur.role_id
        where ur.user_id = auth.uid()
          and ur.is_active
          and r.code = 'it_admin'
          and (p_school_id is null or ur.school_id is null or ur.school_id = p_school_id)
      )
    )
  )
$$;

commit;
