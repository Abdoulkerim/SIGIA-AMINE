begin;

-- These SECURITY DEFINER helpers are called by RLS policies. Authenticated
-- users need EXECUTE for PostgreSQL to evaluate those policies; each helper
-- returns only whether the requested slot/assessment belongs to the caller.
revoke all on function app.is_teacher_for_timetable_slot(uuid) from public, anon;
grant execute on function app.is_teacher_for_timetable_slot(uuid) to authenticated;

revoke all on function app.is_teacher_for_assessment(uuid) from public, anon;
grant execute on function app.is_teacher_for_assessment(uuid) to authenticated;

commit;
