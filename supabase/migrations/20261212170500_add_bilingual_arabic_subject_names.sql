begin;

alter table public.subjects
  add column if not exists name_fr text,
  add column if not exists name_ar text;

create or replace function public.create_arabic_subject(
  p_code text,
  p_name text,
  p_weekly_hours numeric default null,
  p_description text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
  v_id uuid;
begin
  select u.school_id into v_school
  from public.users u
  where u.id = auth.uid() and u.status = 'active'::app.user_status;

  if v_school is null or not (
    app.has_permission('arabic.manage', v_school) or app.is_super_admin()
  ) then
    raise exception 'Accès à la création des matières Arabe refusé';
  end if;
  if p_code is null or length(trim(p_code)) not between 1 and 50
    or p_name is null or length(trim(p_name)) not between 1 and 120 then
    raise exception 'Code ou nom français de matière invalide';
  end if;
  if p_weekly_hours is not null and p_weekly_hours <= 0 then
    raise exception 'Le volume horaire doit être positif';
  end if;
  if p_description is not null and length(trim(p_description)) > 1000 then
    raise exception 'La description de la matière est trop longue';
  end if;

  insert into public.subjects (
    school_id, code, name, name_fr, domain, coefficient, weekly_hours, description, is_active
  ) values (
    v_school, trim(p_code), trim(p_name), trim(p_name), 'arabe', 1,
    p_weekly_hours, nullif(trim(p_description), ''), true
  )
  returning id into v_id;

  return v_id;
end;
$$;

create or replace function public.update_arabic_subject(
  p_subject_id uuid,
  p_code text,
  p_name text,
  p_weekly_hours numeric default null,
  p_description text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
  v_subject_id uuid;
begin
  select u.school_id into v_school
  from public.users u
  where u.id = auth.uid() and u.status = 'active'::app.user_status;

  if v_school is null or not (
    app.has_permission('arabic.manage', v_school) or app.is_super_admin()
  ) then
    raise exception 'Accès à la modification des matières Arabe refusé';
  end if;
  if p_code is null or length(trim(p_code)) not between 1 and 50
    or p_name is null or length(trim(p_name)) not between 1 and 120 then
    raise exception 'Code ou nom français de matière invalide';
  end if;
  if p_weekly_hours is not null and p_weekly_hours <= 0 then
    raise exception 'Le volume horaire doit être positif';
  end if;
  if p_description is not null and length(trim(p_description)) > 1000 then
    raise exception 'La description de la matière est trop longue';
  end if;

  select s.id into v_subject_id
  from public.subjects s
  where s.id = p_subject_id and s.school_id = v_school and s.domain = 'arabe'
  for update;
  if not found then raise exception 'Matière Arabe introuvable'; end if;

  begin
    update public.subjects s
    set code = trim(p_code),
        name = trim(p_name),
        name_fr = trim(p_name),
        weekly_hours = p_weekly_hours,
        description = nullif(trim(p_description), '')
    where s.id = v_subject_id and s.school_id = v_school and s.domain = 'arabe'
    returning s.id into v_subject_id;
  exception when unique_violation then
    raise exception 'Une matière de cet établissement utilise déjà ce code ou ce nom français';
  end;

  if v_subject_id is null then raise exception 'Matière Arabe introuvable'; end if;
  return v_subject_id;
end;
$$;

create or replace function public.create_arabic_subject_bilingual(
  p_code text,
  p_name_fr text,
  p_name_ar text,
  p_weekly_hours numeric default null,
  p_description text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
  v_id uuid;
begin
  select u.school_id into v_school
  from public.users u
  where u.id = auth.uid() and u.status = 'active'::app.user_status;

  if v_school is null or not (
    app.has_permission('arabic.manage', v_school) or app.is_super_admin()
  ) then
    raise exception 'Accès à la création des matières Arabe refusé';
  end if;
  if p_code is null or length(trim(p_code)) not between 1 and 50
    or p_name_fr is null or length(trim(p_name_fr)) not between 1 and 120
    or p_name_ar is null or length(trim(p_name_ar)) not between 1 and 120 then
    raise exception 'Code et noms français/arabe obligatoires';
  end if;
  if p_weekly_hours is not null and p_weekly_hours <= 0 then
    raise exception 'Le volume horaire doit être positif';
  end if;
  if p_description is not null and length(trim(p_description)) > 1000 then
    raise exception 'La description de la matière est trop longue';
  end if;

  insert into public.subjects (
    school_id, code, name, name_fr, name_ar, domain, coefficient,
    weekly_hours, description, is_active
  ) values (
    v_school, trim(p_code), trim(p_name_fr), trim(p_name_fr), trim(p_name_ar),
    'arabe', 1, p_weekly_hours, nullif(trim(p_description), ''), true
  )
  returning id into v_id;

  return v_id;
end;
$$;

create or replace function public.update_arabic_subject_bilingual(
  p_subject_id uuid,
  p_code text,
  p_name_fr text,
  p_name_ar text,
  p_weekly_hours numeric default null,
  p_description text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
  v_subject_id uuid;
begin
  select u.school_id into v_school
  from public.users u
  where u.id = auth.uid() and u.status = 'active'::app.user_status;

  if v_school is null or not (
    app.has_permission('arabic.manage', v_school) or app.is_super_admin()
  ) then
    raise exception 'Accès à la modification des matières Arabe refusé';
  end if;
  if p_code is null or length(trim(p_code)) not between 1 and 50
    or p_name_fr is null or length(trim(p_name_fr)) not between 1 and 120
    or p_name_ar is null or length(trim(p_name_ar)) not between 1 and 120 then
    raise exception 'Code et noms français/arabe obligatoires';
  end if;
  if p_weekly_hours is not null and p_weekly_hours <= 0 then
    raise exception 'Le volume horaire doit être positif';
  end if;
  if p_description is not null and length(trim(p_description)) > 1000 then
    raise exception 'La description de la matière est trop longue';
  end if;

  select s.id into v_subject_id
  from public.subjects s
  where s.id = p_subject_id and s.school_id = v_school and s.domain = 'arabe'
  for update;
  if not found then raise exception 'Matière Arabe introuvable'; end if;

  begin
    update public.subjects s
    set code = trim(p_code),
        name = trim(p_name_fr),
        name_fr = trim(p_name_fr),
        name_ar = trim(p_name_ar),
        weekly_hours = p_weekly_hours,
        description = nullif(trim(p_description), '')
    where s.id = v_subject_id and s.school_id = v_school and s.domain = 'arabe'
    returning s.id into v_subject_id;
  exception when unique_violation then
    raise exception 'Une matière de cet établissement utilise déjà ce code ou ce nom français';
  end;

  if v_subject_id is null then raise exception 'Matière Arabe introuvable'; end if;
  return v_subject_id;
end;
$$;

drop function if exists public.get_arabic_subject_catalog();
create function public.get_arabic_subject_catalog()
returns table (
  id uuid,
  code text,
  name text,
  name_fr text,
  name_ar text,
  weekly_hours numeric,
  description text,
  is_active boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
begin
  select u.school_id into v_school
  from public.users u
  where u.id = auth.uid() and u.status = 'active'::app.user_status;

  if v_school is null or not (
    app.has_permission('arabic.manage', v_school) or app.is_super_admin()
  ) then
    raise exception 'Accès au catalogue des matières Arabe refusé';
  end if;

  return query
  select s.id, s.code, s.name, s.name_fr, s.name_ar,
         s.weekly_hours, s.description, s.is_active
  from public.subjects s
  where s.school_id = v_school and s.domain = 'arabe'
  order by s.name_fr, s.name;
end;
$$;

revoke all on function public.create_arabic_subject_bilingual(text, text, text, numeric, text) from public, anon;
revoke all on function public.update_arabic_subject_bilingual(uuid, text, text, text, numeric, text) from public, anon;
revoke all on function public.get_arabic_subject_catalog() from public, anon;
grant execute on function public.create_arabic_subject_bilingual(text, text, text, numeric, text) to authenticated;
grant execute on function public.update_arabic_subject_bilingual(uuid, text, text, text, numeric, text) to authenticated;
grant execute on function public.get_arabic_subject_catalog() to authenticated;

notify pgrst, 'reload schema';
commit;
