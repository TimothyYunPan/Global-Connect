begin;

alter table public.appointments
  add column if not exists cancellation_reason text;

comment on column public.appointments.cancellation_reason is
  'Optional note when status becomes cancelled (mentor or mentee).';

commit;
