-- Introduce `finished` for closed sessions (happened or no-show).
-- The new enum value cannot be used until this transaction commits.
do $$ begin
  alter type appointment_status add value 'finished';
exception
  when duplicate_object then null;
end $$;
