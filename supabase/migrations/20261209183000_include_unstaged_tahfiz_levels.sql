begin;

create or replace function public.get_tahfiz_level_assessment_form_options()
returns jsonb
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
    app.has_permission('tahfiz.manage', v_school) or app.is_super_admin()
  ) then raise exception 'Accès au formulaire d’évaluation Tahfiz refusé'; end if;

  return jsonb_build_object(
    'years', coalesce((
      select jsonb_agg(jsonb_build_object('id', sy.id, 'name', sy.name, 'is_current', sy.is_current) order by sy.start_date desc)
      from public.school_years sy where sy.school_id = v_school
    ), '[]'::jsonb),
    'periods', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', ap.id, 'name', ap.name, 'school_year_id', ap.school_year_id,
        'is_closed', ap.is_closed
      ) order by ap.sequence_no)
      from public.academic_periods ap
      join public.school_years sy on sy.id = ap.school_year_id
      where sy.school_id = v_school and not ap.is_closed
    ), '[]'::jsonb),
    'levels', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', l.id, 'name', l.name, 'name_fr', l.name_fr, 'code', l.code
      ) order by l.sequence_no, l.name)
      from public.tahfiz_levels l
      where l.school_id = v_school and l.is_active
        and (l.education_stage is null or app.can_access_education_stage(v_school, l.education_stage))
    ), '[]'::jsonb),
    'surahs', coalesce((
      select jsonb_agg(jsonb_build_object('id', q.id, 'name_fr', q.name_fr, 'name_ar', q.name_ar) order by q.surah_number)
      from public.quran_surahs q
    ), '[]'::jsonb),
    'teachers', coalesce((
      select jsonb_agg(jsonb_build_object('id', e.id, 'first_name', e.first_name, 'last_name', e.last_name) order by e.last_name, e.first_name)
      from public.employees e
      where e.school_id = v_school and e.status = 'active'
    ), '[]'::jsonb),
    'responsibilities', coalesce((
      select jsonb_agg(jsonb_build_object(
        'level_id', a.tahfiz_level_id, 'surah_id', a.surah_id, 'teacher_id', a.teacher_id
      ) order by a.tahfiz_level_id, a.surah_id, a.teacher_id)
      from public.tahfiz_level_surah_teacher_assignments a
      join public.tahfiz_levels l on l.id = a.tahfiz_level_id
      where a.school_id = v_school and a.is_active
        and (l.education_stage is null or app.can_access_education_stage(v_school, l.education_stage))
    ), '[]'::jsonb),
    'types', coalesce((
      select jsonb_agg(jsonb_build_object('id', at.id, 'name', at.name) order by at.name)
      from public.assessment_types at
      where at.school_id = v_school and at.is_active
    ), '[]'::jsonb)
  );
end;
$$;

commit;
