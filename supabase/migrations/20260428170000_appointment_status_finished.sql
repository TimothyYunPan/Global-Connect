-- Introduce `finished` for closed sessions (happened or no-show). Migrate from `completed`.
do $$ begin
  alter type appointment_status add value 'finished';
exception
  when duplicate_object then null;
end $$;

update appointments
set status = 'finished'::appointment_status
where status = 'completed'::appointment_status;
