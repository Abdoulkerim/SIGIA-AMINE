begin;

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
    raise exception 'Code ou nom de matière invalide';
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
        weekly_hours = p_weekly_hours,
        description = nullif(trim(p_description), '')
    where s.id = v_subject_id and s.school_id = v_school and s.domain = 'arabe'
    returning s.id into v_subject_id;
  exception when unique_violation then
    raise exception 'Une matière de cet établissement utilise déjà ce code ou ce nom';
  end;

  if v_subject_id is null then raise exception 'Matière Arabe introuvable'; end if;
  return v_subject_id;
end;
$$;

create or replace function public.delete_arabic_subject(p_subject_id uuid)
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
    raise exception 'Accès à la suppression des matières Arabe refusé';
  end if;

  select s.id into v_subject_id
  from public.subjects s
  where s.id = p_subject_id and s.school_id = v_school and s.domain = 'arabe'
  for update;
  if not found then raise exception 'Matière Arabe introuvable'; end if;

  if exists (
    select 1
    from public.subject_class_assignments a
    where a.subject_id = v_subject_id
  ) then
    raise exception 'Cette matière est encore affectée à une classe. Retirez cette affectation avant de la supprimer.';
  end if;

  begin
    delete from public.subjects s
    where s.id = v_subject_id and s.school_id = v_school and s.domain = 'arabe';
  exception when foreign_key_violation then
    raise exception 'Cette matière est utilisée par des affectations ou des évaluations et ne peut pas être supprimée. Désactivez-la plutôt.';
  end;

  return v_subject_id;
end;
$$;

revoke all on function public.update_arabic_subject(uuid, text, text, numeric, text) from public, anon;
revoke all on function public.delete_arabic_subject(uuid) from public, anon;
grant execute on function public.update_arabic_subject(uuid, text, text, numeric, text) to authenticated;
grant execute on function public.delete_arabic_subject(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
