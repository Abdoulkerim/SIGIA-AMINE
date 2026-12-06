begin;

create or replace function app.validate_payment_allocation()
returns trigger language plpgsql security definer set search_path=public,app as $$
declare
  v_payment_school uuid;
  v_payment_amount numeric(14,2);
  v_existing numeric(14,2);
  v_target_school uuid;
  v_target_total numeric(14,2);
  v_payment_student uuid;
  v_target_student uuid;
  v_target_paid numeric(14,2);
begin
  if new.amount <= 0 then raise exception 'INVALID_PAYMENT_ALLOCATION_AMOUNT'; end if;
  if new.invoice_id is null and new.student_charge_id is null then raise exception 'ALLOCATION_NEEDS_INVOICE_OR_CHARGE'; end if;
  if new.invoice_id is not null and new.student_charge_id is not null then raise exception 'ALLOCATION_TARGET_MUST_BE_SINGLE'; end if;
  select school_id, amount, student_id into v_payment_school,v_payment_amount,v_payment_student from public.payments where id=new.payment_id for update;
  if v_payment_school is null then raise exception 'PAYMENT_NOT_FOUND'; end if;
  select coalesce(sum(amount),0) into v_existing from public.payment_allocations where payment_id=new.payment_id and id<>coalesce(new.id,'00000000-0000-0000-0000-000000000000');
  if v_existing + new.amount > v_payment_amount + 0.005 then raise exception 'PAYMENT_OVERALLOCATED'; end if;
  if new.invoice_id is not null then
    select school_id,total,student_id into v_target_school,v_target_total,v_target_student from public.invoices where id=new.invoice_id for update;
    if v_target_school is null or v_target_school<>v_payment_school then raise exception 'ALLOCATION_CROSS_SCHOOL_INVOICE'; end if;
    if v_payment_student is not null and v_target_student is not null and v_payment_student<>v_target_student then raise exception 'PAYMENT_STUDENT_INVOICE_MISMATCH'; end if;
    select coalesce(sum(amount),0) into v_target_paid from public.payment_allocations where invoice_id=new.invoice_id and id<>coalesce(new.id,'00000000-0000-0000-0000-000000000000');
    if v_target_paid + new.amount > v_target_total then raise exception 'INVOICE_OVERALLOCATED'; end if;
  else
    select school_id,amount_due,student_id into v_target_school,v_target_total,v_target_student from public.student_charges where id=new.student_charge_id for update;
    if v_target_school is null or v_target_school<>v_payment_school then raise exception 'ALLOCATION_CROSS_SCHOOL_CHARGE'; end if;
    if v_payment_student is not null and v_payment_student<>v_target_student then raise exception 'PAYMENT_STUDENT_CHARGE_MISMATCH'; end if;
    select coalesce(sum(amount),0) into v_target_paid from public.payment_allocations where student_charge_id=new.student_charge_id and id<>coalesce(new.id,'00000000-0000-0000-0000-000000000000');
    if v_target_paid + new.amount > v_target_total + 0.005 then raise exception 'CHARGE_OVERALLOCATED'; end if;
  end if;
  return new;
end $$;

commit;
