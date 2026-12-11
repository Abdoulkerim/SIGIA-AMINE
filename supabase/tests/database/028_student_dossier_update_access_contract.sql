begin;
select plan(2);

select ok(
  position(
    'app.has_permission(''students.manage'', s.school_id)'
    in pg_get_functiondef('app.can_access_student(uuid)'::regprocedure)
  ) > 0,
  'student managers can access student rows across stages in their school'
);

select ok(
  exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'students'
      and policyname = 'students_update_staff'
      and cmd = 'UPDATE'
      and coalesce(qual, '') like '%students.manage%'
      and coalesce(with_check, '') like '%students.manage%'
  ),
  'student dossier updates remain restricted to authorized student managers'
);

select * from finish();
rollback;
