begin;
select plan(2);

with definition as (
  select pg_get_functiondef('public.finalize_enrollment(uuid,uuid)'::regprocedure) as body
)
select ok(
  strpos(body, 'status = ''approved''') > 0
  and strpos(body, 'status = ''enrolled''') > strpos(body, 'status = ''approved'''),
  'pending enrollments transition through approved before enrolled'
)
from definition;

select ok(
  has_function_privilege('authenticated', 'public.finalize_enrollment(uuid,uuid)', 'execute')
  and not has_function_privilege('anon', 'public.finalize_enrollment(uuid,uuid)', 'execute'),
  'only authenticated users can execute enrollment finalization'
);

select * from finish();
rollback;
