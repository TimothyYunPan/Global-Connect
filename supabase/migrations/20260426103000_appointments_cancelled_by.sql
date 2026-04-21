begin;

alter table public.appointments
  add column if not exists cancelled_by text;

alter table public.appointments
  drop constraint if exists appointments_cancelled_by_check;

alter table public.appointments
  add constraint appointments_cancelled_by_check
  check (cancelled_by is null or cancelled_by in ('mentor', 'mentee'));

comment on column public.appointments.cancelled_by is
  'Who cancelled the session when status is cancelled (mentor vs mentee).';

commit;
