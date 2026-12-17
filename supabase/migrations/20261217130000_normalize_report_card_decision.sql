begin;

create or replace function app.normalize_report_card_decision()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.decision in ('À reprendre', 'A reprendre') then
    new.decision := 'Échoué';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_normalize_report_card_decision on public.report_cards;
create trigger trg_normalize_report_card_decision
before insert or update on public.report_cards
for each row execute function app.normalize_report_card_decision();

notify pgrst, 'reload schema';

commit;
