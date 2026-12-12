begin;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on p.code = 'students.manage'
where r.code in ('admin', 'direction', 'academic_director', 'it_admin')
on conflict do nothing;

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
    or (
      not exists (
        select 1
        from public.user_permission_overrides o
        join public.permissions p on p.id = o.permission_id
        where o.user_id = auth.uid()
          and p.code = p_code
          and not o.is_granted
          and (p_school_id is null or o.school_id = p_school_id)
      )
      and (
        exists (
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
        or exists (
          select 1
          from public.user_permission_overrides o
          join public.permissions p on p.id = o.permission_id
          where o.user_id = auth.uid()
            and p.code = p_code
            and o.is_granted
            and (p_school_id is null or o.school_id = p_school_id)
        )
        or (
          p_code in ('users.manage', 'students.manage')
          and exists (
            select 1
            from public.user_roles ur
            join public.roles r on r.id = ur.role_id
            join public.users u on u.id = ur.user_id
            where ur.user_id = auth.uid()
              and ur.is_active
              and u.status = 'active'::app.user_status
              and r.code = 'it_admin'
              and (p_school_id is null or ur.school_id is null or ur.school_id = p_school_id)
          )
        )
      )
    )
  );
$$;

create or replace function public.can_manage_student_dossier(p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
    and exists (
      select 1
      from public.students s
      where s.id = p_student_id
        and (
          app.has_permission('students.manage', s.school_id)
          or app.is_super_admin()
        )
    );
$$;

revoke all on function app.has_permission(text, uuid) from public, anon;
grant execute on function app.has_permission(text, uuid) to authenticated;
revoke all on function public.can_manage_student_dossier(uuid) from public, anon;
grant execute on function public.can_manage_student_dossier(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
