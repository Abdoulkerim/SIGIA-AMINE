begin;
select plan(1);

do $$
begin
  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'tahfiz_levels'
      and column_name = 'name_fr'
      and data_type = 'text'
  ) then
    raise exception 'La colonne tahfiz_levels.name_fr est manquante';
  end if;
  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'student_tahfiz'
      and column_name = 'arabic_full_name'
      and data_type = 'text'
  ) then
    raise exception 'La colonne student_tahfiz.arabic_full_name est manquante';
  end if;
end
$$;

select pass('Tahfiz display columns are available');
select * from finish();
rollback;
